import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');

const UNKNOWN = Symbol('unknown');
const SPREAD = Symbol('spread');
const NODE = Symbol('node');
const OBJECT = Symbol('Object');
const COMPONENT = Symbol('component');
const ENV = new Proxy({}, { get: (target, key) => (typeof key === 'symbol' ? Reflect.get(target, key) : null), has: () => true });

const FAMILY = /^(test|it|describe)(\.(describe|only|skip|fixme|fail|concurrent|serial|parallel|todo|sequential|each))*$/;
const CONDITIONAL = /\.(skip|fixme|fail)$/;
const SPEC = /^tests\/specs\//;

const unwrap = (node) => {
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node))) node = node.expression;
  return node;
};
const calleeName = (node) => {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) {
    const left = calleeName(node.expression);
    return left === null ? null : `${left}.${node.name.text}`;
  }
  return null;
};
const display = (value) => (Object.is(value, -0) ? '-0' : value === undefined || value === null || ['number', 'boolean', 'string'].includes(typeof value) ? String(value) : UNKNOWN);
const isPlain = (value) => value && typeof value === 'object' && !Array.isArray(value) && !value[SPREAD] && !value.fn && !(value instanceof RegExp) && value !== UNKNOWN;

function inspect(value, nested = false) {
  if (value === UNKNOWN || (value && typeof value === 'object' && (value[SPREAD] || value.fn))) return UNKNOWN;
  if (typeof value === 'string') return nested ? `'${value}'` : value;
  if (Array.isArray(value)) {
    const items = value.map((item) => inspect(item, true));
    return items.includes(UNKNOWN) ? UNKNOWN : items.length ? `[ ${items.join(', ')} ]` : '[]';
  }
  if (value && typeof value === 'object') {
    const items = Object.entries(value).map(([key, item]) => [key, inspect(item, true)]);
    return items.some(([, item]) => item === UNKNOWN) ? UNKNOWN : items.length ? `{ ${items.map(([key, item]) => `${key}: ${item}`).join(', ')} }` : '{}';
  }
  return display(value);
}

function json(value, nested = false) {
  if (value === UNKNOWN) return UNKNOWN;
  if (value === undefined) return nested ? 'null' : 'undefined';
  if (Array.isArray(value)) {
    const parts = value.map((item) => json(item, true));
    return parts.includes(UNKNOWN) ? UNKNOWN : `[${parts.join(',')}]`;
  }
  if (value && typeof value === 'object') {
    if (!isPlain(value)) return UNKNOWN;
    const parts = Object.entries(value).filter(([, v]) => v !== undefined).map(([key, v]) => [key, json(v, true)]);
    return parts.some(([, v]) => v === UNKNOWN) ? UNKNOWN : `{${parts.map(([key, v]) => `${JSON.stringify(key)}:${v}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function formatEach(title, row, where) {
  const positional = Array.isArray(row) ? [...row] : [row];
  let result = title.replace(/\$([\w$]+(?:\.[\w$]+)*)/g, (_, path) => {
    const value = inspect(path.split('.').reduce((v, key) => (v && typeof v === 'object' && v !== UNKNOWN && key in v ? v[key] : UNKNOWN), row));
    if (value === UNKNOWN) throw new Error(`${where}: cannot resolve $${path} in an each title`);
    return value;
  });
  result = result.replace(/%[sdifjo%]/g, (placeholder) => {
    if (placeholder === '%%') return '%';
    const value = positional.shift();
    const text = placeholder === '%j' ? json(value) : inspect(value);
    if (text === UNKNOWN) throw new Error(`${where}: cannot resolve ${placeholder} in an each title`);
    return text;
  });
  return result;
}

const METHODS = {
  slice: (value, args) => (Array.isArray(value) || typeof value === 'string' ? value.slice(...args) : UNKNOWN),
  split: (value, args) => (typeof value === 'string' && typeof args[0] === 'string' ? value.split(args[0]) : UNKNOWN),
  join: (value, args) => (Array.isArray(value) && value.every((v) => display(v) !== UNKNOWN) ? value.join(args[0] ?? ',') : UNKNOWN),
  replaceAll: (value, args) => (typeof value === 'string' && typeof args[0] === 'string' && typeof args[1] === 'string' ? value.replaceAll(args[0], args[1]) : UNKNOWN),
  replace: (value, args) => (typeof value === 'string' && (typeof args[0] === 'string' || args[0] instanceof RegExp) && typeof args[1] === 'string' ? value.replace(args[0], args[1]) : UNKNOWN),
  toLowerCase: (value) => (typeof value === 'string' ? value.toLowerCase() : UNKNOWN),
  toUpperCase: (value) => (typeof value === 'string' ? value.toUpperCase() : UNKNOWN),
  trim: (value) => (typeof value === 'string' ? value.trim() : UNKNOWN),
  includes: (value, args) => (Array.isArray(value) || typeof value === 'string' ? value.includes(args[0]) : UNKNOWN),
  startsWith: (value, args) => (typeof value === 'string' ? value.startsWith(args[0]) : UNKNOWN),
  test: (value, args) => (value instanceof RegExp && typeof args[0] === 'string' ? value.test(args[0]) : UNKNOWN),
};

export class Upstream {
  constructor({ read, exists, list = () => [], components, helpers = [] }) {
    this.read = read;
    this.exists = exists;
    this.list = list;
    this.components = new Set(components);
    this.helpers = new Set(helpers);
    this.entries = [];
    this.sources = new Map();
  }

  sharedFixtures() {
    const prefix = 'apps/playground/src/fixtures/';
    const frameworks = ['react', 'vue', 'web', 'svelte', 'solid'];
    const byFixture = new Map();
    for (const path of this.list()) {
      if (!path.startsWith(prefix)) continue;
      const parts = path.slice(prefix.length).split('/');
      if (parts.length !== 2) continue;
      const [fixture, file] = parts;
      const match = /^(.+)\.tsx?$/.exec(file);
      if (!match) continue;
      if (!byFixture.has(fixture)) byFixture.set(fixture, new Set());
      byFixture.get(fixture).add(match[1]);
    }
    return [...byFixture.entries()]
      .filter(([fixture, found]) => !/-perf$|^leaks$/.test(fixture) && frameworks.every((fw) => found.has(fw)))
      .map(([fixture]) => fixture)
      .sort();
  }

  source(path) {
    if (!this.sources.has(path)) {
      const sf = ts.createSourceFile(path, this.read(path), ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const imports = new Map();
      const componentOf = new Map();
      for (const statement of sf.statements) {
        if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
        const specifier = statement.moduleSpecifier.text;
        const match = specifier.match(/(?:^|\/)src\/components\/([^/]+)\/([^/]+)$/);
        const component = match && (this.components.has(match[2]) ? match[2] : this.components.has(match[1]) ? match[1] : null);
        const bindings = statement.importClause?.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            const imported = (element.propertyName ?? element.name).text;
            imports.set(element.name.text, { specifier, name: imported });
            const named = imported.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
            if (match && this.components.has(named)) componentOf.set(element.name.text, named);
            else if (component) componentOf.set(element.name.text, component);
          }
        }
      }
      this.sources.set(path, { path, sf, imports, componentOf });
    }
    return this.sources.get(path);
  }

  resolve(from, specifier) {
    if (!specifier.startsWith('.')) return null;
    const parts = from.split('/').slice(0, -1);
    for (const part of specifier.split('/')) {
      if (part === '..') parts.pop();
      else if (part !== '.') parts.push(part);
    }
    const base = parts.join('/');
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((candidate) => this.exists(candidate)) ?? null;
  }

  declaration(name, node, file) {
    for (let scope = node; scope; scope = scope.parent) {
      const statements = ts.isSourceFile(scope) || ts.isBlock(scope) || ts.isModuleBlock(scope) ? scope.statements
        : ts.isCaseClause(scope) || ts.isDefaultClause(scope) ? scope.statements : null;
      if (ts.isFunctionLike(scope)) {
        for (const parameter of scope.parameters ?? []) if (ts.isIdentifier(parameter.name) && parameter.name.text === name) return { parameter };
      }
      if (!statements) continue;
      for (const statement of statements) {
        if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return { node: statement, file };
        if (ts.isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            if (ts.isIdentifier(declaration.name) && declaration.name.text === name) return { node: declaration, file };
            if (ts.isObjectBindingPattern(declaration.name)) {
              for (const element of declaration.name.elements) {
                if (ts.isIdentifier(element.name) && element.name.text === name) {
                  const prop = element.propertyName ? (ts.isIdentifier(element.propertyName) || ts.isStringLiteral(element.propertyName) ? element.propertyName.text : null) : element.name.text;
                  if (prop !== null) return { node: declaration, file, prop };
                }
              }
            }
            if (ts.isArrayBindingPattern(declaration.name)) {
              for (let idx = 0; idx < declaration.name.elements.length; idx += 1) {
                const element = declaration.name.elements[idx];
                if (ts.isBindingElement(element) && ts.isIdentifier(element.name) && element.name.text === name) return { node: declaration, file, index: idx };
              }
            }
          }
        }
      }
    }
    const imported = file.imports.get(name);
    if (imported) {
      const path = this.resolve(file.path, imported.specifier);
      if (path) {
        const other = this.source(path);
        return this.declaration(imported.name, other.sf, other);
      }
    }
    return null;
  }

  declaredLocally(name, node) {
    const found = this.declaration(name, node, { imports: new Map() });
    return Boolean(found);
  }

  lookup(name, node, scope) {
    if (Object.hasOwn(scope.bindings, name)) return scope.bindings[name];
    if (scope.file.componentOf.has(name) && !this.declaredLocally(name, node)) return { [COMPONENT]: scope.file.componentOf.get(name) };
    if (name === 'process') return { env: ENV };
    if (name === 'Object') return OBJECT;
    if (name === 'Number') return { fn: { native: Number }, NaN: Number.NaN, POSITIVE_INFINITY: Number.POSITIVE_INFINITY, NEGATIVE_INFINITY: Number.NEGATIVE_INFINITY, MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER, MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER };
    if (name === 'String') return { fn: { native: String } };
    if (name === 'NaN') return Number.NaN;
    if (name === 'Infinity') return Number.POSITIVE_INFINITY;
    if (name === 'undefined') return undefined;
    const found = this.declaration(name, node, scope.file);
    if (!found?.node) return UNKNOWN;
    scope.resolving ??= new Set();
    if (scope.resolving.has(found.node)) return UNKNOWN;
    scope.resolving.add(found.node);
    try {
      const declaration = found.node;
      const bindings = found.file === scope.file ? scope.bindings : {};
      if (ts.isFunctionDeclaration(declaration)) {
        if (found.file.path === 'tests/fixture-files.ts' && declaration.name?.text === 'sharedFixtures') {
          return { fn: { native: () => this.sharedFixtures() } };
        }
        return this.functionValue(declaration, { file: found.file, bindings });
      }
      if (!declaration.initializer) return UNKNOWN;
      const value = this.evaluate(declaration.initializer, { file: found.file, bindings, resolving: scope.resolving });
      if (found.prop !== undefined) return isPlain(value) && found.prop in value ? value[found.prop] : UNKNOWN;
      if (found.index !== undefined) return Array.isArray(value) && found.index < value.length ? value[found.index] : UNKNOWN;
      return value;
    } finally {
      scope.resolving.delete(found.node);
    }
  }

  functionValue(node, scope) {
    const params = node.parameters.map((parameter) => (ts.isIdentifier(parameter.name) ? parameter.name.text
      : ts.isObjectBindingPattern(parameter.name) ? { names: parameter.name.elements.map((element) => element.name.getText()) }
      : ts.isArrayBindingPattern(parameter.name) ? { positions: parameter.name.elements.map((element) => (ts.isBindingElement(element) ? element.name.getText() : null)) } : null));
    let body = node.body;
    if (body && ts.isBlock(body)) {
      const only = body.statements.length === 1 && ts.isReturnStatement(body.statements[0]) ? body.statements[0].expression : null;
      body = only;
    }
    return { fn: { params, body, scope }, [NODE]: { node, file: scope.file } };
  }

  call(value, args) {
    const fn = value?.fn;
    if (!fn || args.includes(UNKNOWN)) return UNKNOWN;
    if (fn.native) return fn.native(args[0]);
    if (!fn.body || fn.params.includes(null)) return UNKNOWN;
    const bindings = { ...fn.scope.bindings };
    fn.params.forEach((param, k) => {
      const arg = args[k];
      if (typeof param === 'string') bindings[param] = arg;
      else if (param.names) for (const name of param.names) bindings[name] = isPlain(arg) && name in arg ? arg[name] : UNKNOWN;
      else param.positions.forEach((name, n) => { if (name) bindings[name] = Array.isArray(arg) && n < arg.length ? arg[n] : UNKNOWN; });
    });
    return this.evaluate(fn.body, { ...fn.scope, bindings });
  }

  evaluate(input, scope) {
    const node = unwrap(input);
    if (!node) return UNKNOWN;
    const value = this.evaluateNode(node, scope);
    if (value && typeof value === 'object' && value !== UNKNOWN && value !== ENV && !value[NODE]) {
      try { Object.defineProperty(value, NODE, { value: { node, file: scope.file }, enumerable: false }); } catch {}
    }
    return value;
  }

  evaluateNode(node, scope) {
    const run = (child) => this.evaluate(child, scope);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isRegularExpressionLiteral(node)) {
      const text = node.text;
      const end = text.lastIndexOf('/');
      return new RegExp(text.slice(1, end), text.slice(end + 1));
    }
    if (ts.isTemplateExpression(node)) {
      let text = node.head.text;
      for (const span of node.templateSpans) {
        const value = run(span.expression);
        const spoken = value === ' ' && ts.isIdentifier(span.expression) && scope.literal?.has(span.expression.text);
        const part = spoken ? 'Space' : display(value);
        if (part === UNKNOWN) return UNKNOWN;
        text += part + span.literal.text;
      }
      return text;
    }
    if (ts.isPrefixUnaryExpression(node)) {
      const operand = run(node.operand);
      if (operand === UNKNOWN) return UNKNOWN;
      if (node.operator === ts.SyntaxKind.MinusToken) return typeof operand === 'number' ? -operand : UNKNOWN;
      if (node.operator === ts.SyntaxKind.ExclamationToken) return !operand;
      return UNKNOWN;
    }
    if (ts.isIdentifier(node)) return this.lookup(node.text, node, scope);
    if (ts.isArrayLiteralExpression(node)) {
      const values = [];
      for (const element of node.elements) {
        if (ts.isSpreadElement(element)) {
          const spread = run(element.expression);
          if (Array.isArray(spread)) values.push(...spread);
          else values.push(UNKNOWN);
        } else values.push(run(element));
      }
      return values;
    }
    if (ts.isObjectLiteralExpression(node)) {
      const object = {};
      for (const property of node.properties) {
        if (ts.isPropertyAssignment(property)) {
          const key = ts.isComputedPropertyName(property.name) ? run(property.name.expression) : property.name.text;
          if (typeof key === 'string' || typeof key === 'number') object[key] = run(property.initializer);
          else object[SPREAD] = true;
        } else if (ts.isShorthandPropertyAssignment(property)) {
          object[property.name.text] = this.lookup(property.name.text, property, scope);
        } else if (ts.isSpreadAssignment(property)) {
          const spread = run(property.expression);
          if (isPlain(spread)) Object.assign(object, spread);
          else object[SPREAD] = true;
        } else if (property.name && !ts.isComputedPropertyName(property.name)) {
          object[property.name.text] = UNKNOWN;
        } else object[SPREAD] = true;
      }
      return object;
    }
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return this.functionValue(node, scope);
    if (ts.isConditionalExpression(node)) {
      const test = run(node.condition);
      return test === UNKNOWN ? UNKNOWN : run(test ? node.whenTrue : node.whenFalse);
    }
    if (ts.isBinaryExpression(node)) {
      const kind = node.operatorToken.kind;
      const left = run(node.left);
      if (kind === ts.SyntaxKind.QuestionQuestionToken) return left === UNKNOWN ? UNKNOWN : left ?? run(node.right);
      if (kind === ts.SyntaxKind.BarBarToken) return left === UNKNOWN ? UNKNOWN : left || run(node.right);
      if (kind === ts.SyntaxKind.AmpersandAmpersandToken) return left === UNKNOWN ? UNKNOWN : left && run(node.right);
      const right = run(node.right);
      if (left === UNKNOWN || right === UNKNOWN) return UNKNOWN;
      switch (kind) {
        case ts.SyntaxKind.EqualsEqualsEqualsToken: case ts.SyntaxKind.EqualsEqualsToken: return left === right;
        case ts.SyntaxKind.ExclamationEqualsEqualsToken: case ts.SyntaxKind.ExclamationEqualsToken: return left !== right;
        case ts.SyntaxKind.PlusToken: return left + right;
        case ts.SyntaxKind.LessThanToken: return left < right;
        case ts.SyntaxKind.GreaterThanToken: return left > right;
        default: return UNKNOWN;
      }
    }
    if (ts.isPropertyAccessExpression(node)) {
      const object = run(node.expression);
      const prop = node.name.text;
      if (prop === 'length' && (typeof object === 'string' || Array.isArray(object))) return object.length;
      if (object && typeof object === 'object' && object !== UNKNOWN && prop in object) return object[prop];
      return UNKNOWN;
    }
    if (ts.isElementAccessExpression(node)) {
      const object = run(node.expression);
      const index = run(node.argumentExpression);
      return object && typeof object === 'object' && object !== UNKNOWN && (typeof index === 'number' || typeof index === 'string') && index in object ? object[index] : UNKNOWN;
    }
    if (ts.isCallExpression(node)) {
      const args = node.arguments.map(run);
      const callee = unwrap(node.expression);
      if (ts.isPropertyAccessExpression(callee)) {
        const target = run(callee.expression);
        const name = callee.name.text;
        if (target === OBJECT && ['keys', 'values', 'entries'].includes(name)) {
          if (!isPlain(args[0])) return UNKNOWN;
          const entries = Object.entries(args[0]);
          return name === 'keys' ? entries.map(([key]) => key) : name === 'values' ? entries.map(([, v]) => v) : entries;
        }
        if (target === UNKNOWN) return UNKNOWN;
        if (['map', 'flatMap', 'filter', 'find'].includes(name)) {
          if (!Array.isArray(target) || !args[0]?.fn) return UNKNOWN;
          const results = target.map((item) => this.call(args[0], [item]));
          if (results.includes(UNKNOWN)) return UNKNOWN;
          if (name === 'map') return results;
          if (name === 'find') return target.find((_, k) => results[k]) ?? UNKNOWN;
          if (name === 'flatMap') return results.flat();
          return target.filter((_, k) => results[k]);
        }
        return METHODS[name] ? METHODS[name](target, args) : UNKNOWN;
      }
      return this.call(run(callee), args);
    }
    return UNKNOWN;
  }

  reach(roots, file) {
    const nodes = [];
    const seen = new Set();
    const visit = (node, inFile) => {
      if (seen.has(node)) return;
      seen.add(node);
      nodes.push({ node, file: inFile });
      const walk = (child) => {
        if (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression) && ['find', 'filter'].includes(child.expression.name.text) && ts.isIdentifier(unwrap(child.expression.expression))) {
          const picked = this.evaluate(child, { file: inFile, bindings: {} });
          const items = Array.isArray(picked) ? picked : [picked];
          if (items.length && items.every((item) => item && typeof item === 'object' && item !== UNKNOWN && item[NODE])) {
            for (const item of items) visit(item[NODE].node, item[NODE].file);
            return;
          }
        }
        if (ts.isIdentifier(child) && !(ts.isPropertyAccessExpression(child.parent) && child.parent.name === child)) {
          const found = this.declaration(child.text, child, inFile);
          if (found?.node && found.node !== node && !seen.has(found.node)) {
            const target = ts.isFunctionDeclaration(found.node) ? found.node : found.node.initializer;
            if (target && found.file === inFile) visit(target, found.file);
            else if (target && !found.file.path.includes('/src/')) visit(target, found.file);
          }
        }
        ts.forEachChild(child, walk);
      };
      ts.forEachChild(node, walk);
    };
    for (const root of roots) visit(root.node ?? root, root.file ?? file);
    return nodes;
  }

  componentOfImport(specifier, binding) {
    const match = specifier.match(/(?:^|\/)src\/components\/([^/]+)\/([^/]+)$/);
    if (!match) return null;
    const named = binding?.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    if (named && this.components.has(named)) return named;
    return this.components.has(match[2]) ? match[2] : this.components.has(match[1]) ? match[1] : null;
  }

  componentsUsed(reached) {
    const used = new Set();
    for (const { node, file } of reached) {
      const walk = (child) => {
        if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword && child.arguments[0] && ts.isStringLiteral(child.arguments[0])) {
          let holder = child.parent;
          while (holder && (ts.isAwaitExpression(holder) || ts.isParenthesizedExpression(holder))) holder = holder.parent;
          const names = holder && ts.isVariableDeclaration(holder) && ts.isObjectBindingPattern(holder.name)
            ? holder.name.elements.map((element) => (element.propertyName ?? element.name).getText()) : [undefined];
          for (const name of names) {
            const component = this.componentOfImport(child.arguments[0].text, name);
            if (component) used.add(component);
          }
        }
        if (ts.isIdentifier(child) && file.componentOf.has(child.text)) used.add(file.componentOf.get(child.text));
        ts.forEachChild(child, walk);
      };
      walk(node);
    }
    return used;
  }

  unitsUsed(reached) {
    const used = new Set();
    const count = (from, specifier, name) => {
      const target = this.resolve(from.path, specifier);
      if (!target?.startsWith('packages/core/src/')) return;
      if (this.helpers.has(name)) used.add(name);
      for (const [entry, { file, names, from: sources }] of this.entries) if ((target === file && names.has(name)) || sources.get(target)?.has(name)) used.add(entry);
    };
    for (const { node, file } of reached) {
      const walk = (child) => {
        if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword && child.arguments[0] && ts.isStringLiteralLike(child.arguments[0])) {
          let holder = child.parent;
          while (holder && (ts.isAwaitExpression(holder) || ts.isParenthesizedExpression(holder))) holder = holder.parent;
          if (holder && ts.isVariableDeclaration(holder) && ts.isObjectBindingPattern(holder.name)) {
            for (const element of holder.name.elements) count(file, child.arguments[0].text, (element.propertyName ?? element.name).getText());
          }
        }
        if (ts.isIdentifier(child) && !(ts.isPropertyAccessExpression(child.parent) && child.parent.name === child)) {
          const imported = file.imports.get(child.text);
          if (imported) count(file, imported.specifier, imported.name);
        }
        ts.forEachChild(child, walk);
      };
      walk(node);
    }
    return used;
  }

  fixturesIn(reached, scope) {
    const fixtures = new Set();
    const names = new Set();
    const unresolved = [];
    const at = (node, file) => `${file.path}:${file.sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    for (const { node, file } of reached) {
      const walk = (child) => {
        if (ts.isCallExpression(child) && calleeName(child.expression) === 'open' && child.arguments[0]) {
          const value = this.evaluate(child.arguments[0], { ...scope, file });
          if (typeof value === 'string') fixtures.add(value);
          else unresolved.push(`${at(child, file)}: open(${child.arguments[0].getText()})`);
        }
        if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child) || ts.isTemplateExpression(child)) {
          const raw = ts.isTemplateExpression(child) ? child.head.text : child.text;
          if (child.getText().includes('fixture=')) {
            let known = raw;
            let complete = !ts.isTemplateExpression(child);
            if (ts.isTemplateExpression(child)) {
              complete = true;
              for (const span of child.templateSpans) {
                const part = display(this.evaluate(span.expression, { ...scope, file }));
                if (part === UNKNOWN) {
                  complete = false;
                  break;
                }
                known += part + span.literal.text;
              }
            }
            const match = known.match(complete ? /fixture=([\w-]+)/ : /fixture=([\w-]+)(?=[&#])/);
            if (match) fixtures.add(match[1]);
            else unresolved.push(`${at(child, file)}: ${child.getText()}`);
          }
          const texts = ts.isTemplateExpression(child) ? [child.head.text, ...child.templateSpans.map((span) => span.literal.text)] : [child.text];
          for (const text of texts) {
            for (const component of this.components) {
              const joined = component.replaceAll('-', '');
              const tag = new RegExp(`(^|[^\\w-])ui-${component}(?![\\w-])`);
              if (tag.test(text) || (component.includes('-') && (text === component || text === joined))) names.add(component);
            }
          }
        }
        ts.forEachChild(child, walk);
      };
      walk(node);
    }
    return { fixtures, names, unresolved };
  }


  scan(path, fixtureComponents) {
    const file = this.source(path);
    const cases = [];
    const where = (node) => `${path}:${file.sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    const fileFixtures = SPEC.test(path) ? this.fixturesIn([{ node: file.sf, file }], { file, bindings: {} }) : null;
    const rowNodes = (bindings) => Object.values(bindings).filter((value) => value && typeof value === 'object' && value[NODE]).map((value) => value[NODE]);
    const markers = (value, found, depth = 0) => {
      if (!value || typeof value !== 'object' || value === UNKNOWN || depth > 6) return found;
      if (value[COMPONENT]) found.add(value[COMPONENT]);
      if (Array.isArray(value)) for (const item of value) markers(item, found, depth + 1);
      else if (!value.fn && !(value instanceof RegExp)) for (const item of Object.values(value)) markers(item, found, depth + 1);
      return found;
    };
    const usesOf = (callback, env) => {
      if (SPEC.test(path)) {
        const own = this.fixturesIn(this.reach([{ node: callback, file }], file), { file, bindings: env.bindings, literal: env.literal });
        if (own.unresolved.length) throw new Error(`cannot read the fixture a test opens: ${own.unresolved.join('; ')}`);
        const fixtures = own.fixtures.size ? own.fixtures : fileFixtures.fixtures;
        for (const fixture of fixtures) fixtureComponents(fixture);
        return { fixtures: [...fixtures].sort(), names: [...own.names].sort() };
      }
      const reached = this.reach([{ node: callback, file }, ...rowNodes(env.bindings)], file);
      const used = this.componentsUsed(reached);
      for (const value of Object.values(env.bindings)) markers(value, used);
      return Object.assign([...used], { units: [...this.unitsUsed(reached)].sort() });
    };
    const visit = (node, envs) => {
      if (ts.isForOfStatement(node) && ts.isVariableDeclarationList(node.initializer) && node.initializer.declarations.length === 1) {
        const pattern = node.initializer.declarations[0].name;
        const literal = ts.isArrayLiteralExpression(unwrap(node.expression));
        const next = envs.flatMap((env) => {
          const rows = this.evaluate(node.expression, { file, bindings: env.bindings, literal: env.literal });
          const literalNames = literal && ts.isIdentifier(pattern) ? new Set([...(env.literal ?? []), pattern.text]) : env.literal;
          return (Array.isArray(rows) ? rows : [UNKNOWN]).map((row) => ({ ...env, literal: literalNames, bindings: { ...env.bindings, ...bind(pattern, row) } }));
        });
        visit(node.statement, next);
        return;
      }
      if (ts.isCallExpression(node)) {
        let callee = node.expression;
        let table = null;
        if (ts.isCallExpression(callee) && calleeName(callee.expression)?.endsWith('.each')) {
          table = callee.arguments[0];
          callee = callee.expression;
        }
        const name = calleeName(callee);
        if (name && FAMILY.test(name) && (table || !name.endsWith('.each')) && node.arguments.length) {
          const first = unwrap(node.arguments[0]);
          const callback = node.arguments.find((argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument));
          const titled = ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first) || ts.isTemplateExpression(first) || ts.isIdentifier(first) || ts.isPropertyAccessExpression(first) || ts.isCallExpression(first);
          if (titled && (callback || name.endsWith('.todo') || node.arguments.length > 1) && !(CONDITIONAL.test(name) && !ts.isStringLiteralLike(first) && !ts.isTemplateExpression(first))) {
            const describe = name.split('.').includes('describe');
            const next = envs.flatMap((env) => {
              const raw = this.evaluate(first, { file, bindings: env.bindings, literal: env.literal });
              if (typeof raw !== 'string') throw new Error(`${where(node)}: cannot resolve the title ${first.getText()}`);
              let rows = [null];
              if (table) {
                rows = this.evaluate(table, { file, bindings: env.bindings, literal: env.literal });
                if (!Array.isArray(rows)) throw new Error(`${where(node)}: cannot resolve the table of ${name}`);
              }
              return rows.map((row) => {
                if (row === UNKNOWN) throw new Error(`${where(node)}: a row of the ${name} table cannot be read`);
                const title = (row === null ? raw : formatEach(raw, row, where(node))).replaceAll(' @enhancement', '');
                const bindings = row === null || !callback ? env.bindings : { ...env.bindings, ...bindParameters(callback, row) };
                return { ...env, bindings, title };
              });
            });
            if (describe) {
              if (callback) visit(callback.body, next.map(({ title, ...env }) => ({ ...env, path: [...env.path, title] })));
            } else {
              for (const env of next) {
                const uses = callback ? usesOf(callback, env) : SPEC.test(path) ? { fixtures: [], names: [] } : [];
                cases.push({ title: [...env.path, env.title].join(' › '), uses: Array.isArray(uses) ? [...uses].sort() : uses, units: uses.units ?? [] });
              }
            }
            return;
          }
        }
      }
      ts.forEachChild(node, (child) => visit(child, envs));
    };
    visit(file.sf, [{ path: [], bindings: {} }]);
    const seen = new Set();
    for (const { title } of cases) {
      if (seen.has(title)) throw new Error(`duplicate upstream test case: ${path}: ${title}`);
      seen.add(title);
    }
    return cases;
  }
}

function bind(pattern, row) {
  if (ts.isIdentifier(pattern)) return { [pattern.text]: row };
  if (ts.isObjectBindingPattern(pattern)) return Object.fromEntries(pattern.elements.map((element) => {
    const key = (element.propertyName ?? element.name).getText();
    return [element.name.getText(), isPlain(row) && key in row ? row[key] : UNKNOWN];
  }));
  if (ts.isArrayBindingPattern(pattern)) return Object.fromEntries(pattern.elements.flatMap((element, k) => (ts.isBindingElement(element) ? [[element.name.getText(), Array.isArray(row) && k < row.length ? row[k] : UNKNOWN]] : [])));
  return {};
}

function bindParameters(callback, row) {
  const bindings = {};
  const values = Array.isArray(row) ? row : [row];
  callback.parameters.forEach((parameter, k) => Object.assign(bindings, bind(parameter.name, values[k] ?? UNKNOWN)));
  return bindings;
}

export function fixtureComponentsOf({ read, list, components }) {
  const known = new Set(components);
  const files = list().filter((path) => path.startsWith('apps/playground/src/'));
  const cache = new Map();
  const imports = (path, seen) => {
    if (seen.has(path)) return [];
    seen.add(path);
    const text = read(path);
    const found = [...text.matchAll(/@ui-sdk\/(?:react|vue|svelte|solid|web|core)\/([a-z-]+)/g)].map((match) => match[1]).filter((name) => known.has(name));
    for (const [, specifier] of text.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+)["']/g)) {
      const parts = path.split('/').slice(0, -1);
      for (const part of specifier.split('/')) {
        if (part === '..') parts.pop();
        else if (part !== '.') parts.push(part);
      }
      const base = parts.join('/');
      const target = files.find((candidate) => [base, `${base}.ts`, `${base}.tsx`, `${base}.vue`, `${base}.svelte`, `${base}/index.ts`].includes(candidate));
      if (target) found.push(...imports(target, seen));
    }
    return found;
  };
  const spokenOf = (text) => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replaceAll('-', ' ').trim();
  const variantComponents = (paths) => {
    const named = new Set();
    for (const path of paths.filter((candidate) => /\.tsx?$/.test(candidate))) {
      const sf = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
      const visit = (node) => {
        if (ts.isObjectLiteralExpression(node)) {
          const text = (key) => {
            const property = node.properties.find((candidate) => ts.isPropertyAssignment(candidate) && candidate.name.getText() === key);
            return property && ts.isStringLiteralLike(property.initializer) ? property.initializer.text : null;
          };
          const id = text('id');
          if (id !== null) {
            const section = text('section');
            const flagged = (key) => node.properties.some((candidate) => ts.isPropertyAssignment(candidate) && candidate.name.getText() === key && candidate.initializer.kind === ts.SyntaxKind.TrueKeyword);
            for (const component of known) {
              const name = component.replaceAll('-', ' ');
              const flag = component.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
              if (id === component || id.startsWith(`${component}-`) || id.endsWith(`-${component}`) || flagged(flag)
                || (section !== null && (spokenOf(section) === name || spokenOf(section).startsWith(`${name} `)))) named.add(component);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return [...named].sort();
  };
  return (fixture) => {
    if (!cache.has(fixture)) {
      const own = files.filter((path) => path.startsWith(`apps/playground/src/fixtures/${fixture}/`));
      if (!own.length) throw new Error(`no playground fixture named ${fixture}`);
      const seen = new Set();
      cache.set(fixture, { components: [...new Set(own.flatMap((path) => imports(path, seen)))].sort(), variants: variantComponents(own) });
    }
    return cache.get(fixture);
  };
}
