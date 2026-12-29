import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const component = (source, name) => {
  const start = source.indexOf(`component ${name}:\n`);
  if (start === -1) throw new Error(`date-picker.contract has no component ${name}`);
  const end = source.indexOf('\ncomponent ', start + 1);
  return source.slice(start, end === -1 ? source.length : end + 1);
};
const once = (text, from, to, what) => {
  if (text.split(from).length !== 2) throw new Error(`date-picker-presets: ${what} must appear exactly once`);
  return text.replace(from, to);
};

const kinds = {
  PresetDatePicker: {
    base: 'DatePicker',
    after: '    value: string\n',
    action: `  action choosePreset(date: string, off: bool, shown: string):
    if !off:
      typed = false
      bad = false
      if date != value:
        onValueChange(date, "preset-press")
      let to = date == "" ? shown : calendarMonthToShow(date, shown, calendarMonthCount(months), pageBy)
      month = to
      monthFor = date
      if to != shown:
        onMonthChange(to, "preset-press")
      if closeOnSelect:
        closing = "preset-press"
        hidePopover(\`\${id}-content\`)
`,
    row: [
      'for checked in [calendarChecked(presets.map(p => calendarFirst(p.value)))] key="checked":',
      '  for offs in [presets.map((p, i) => datePickerPresetOff(calendarAt(checked, i), p.value.length, ok, unavailable, disabled, readOnly))] key="offs":',
      '    row gap=8 flex-wrap="wrap" max-width="100%":',
      '      for p, i in presets key=p.label:',
      '        button p.label id=`${id}-preset-${i}`',
      '          testId=`${id}-preset-${i}`',
      '          aria-pressed=(calendarFirst(p.value) == calendarAt(ok, 2))',
      '          disabled=(offs.at(i) == some(true))',
      '          press=choosePreset(calendarAt(checked, i), offs.at(i) == some(true), shown)',
    ],
  },
  PresetDateRangePicker: {
    base: 'DateRangePicker',
    after: '    value: string[]\n',
    action: `  action choosePreset(picked: string[], off: bool, shown: string, current: string[]):
    if !off:
      startTyped = false
      endTyped = false
      startBad = false
      endBad = false
      anchor = ""
      hover = ""
      kept = false
      if picked != current:
        onValueChange(picked, "preset-press")
      let to = picked.length == 0 ? shown : calendarMonthToShow(calendarFirst(picked), shown, calendarMonthCount(months), pageBy)
      month = to
      monthFor = picked
      if to != shown:
        onMonthChange(to, "preset-press")
      if closeOnSelect:
        closing = "preset-press"
        hidePopover(\`\${id}-content\`)
`,
    row: [
      'for rows in [presets.map(p => calendarRangeValue(p.value))] key="rows":',
      '  for offs in [presets.map((p, i) => dateRangePresetOff(p.value, match rows.at(i) { case some(r) => r, case none => [] }, ok, unavailable, minDays, maxDays, allowUnavailable, disabled, readOnly))] key="offs":',
      '    row gap=8 flex-wrap="wrap" max-width="100%":',
      '      for p, i in presets key=p.label:',
      '        button p.label id=`${id}-preset-${i}`',
      '          testId=`${id}-preset-${i}`',
      '          aria-pressed=((match rows.at(i) { case some(r) => r, case none => [] }) == dates)',
      '          disabled=(offs.at(i) == some(true))',
      '          press=choosePreset(match rows.at(i) { case some(r) => r, case none => [] }, offs.at(i) == some(true), shown, dates)',
    ],
  },
};

export function presetVariant(source, name) {
  const { base, after, action, row } = kinds[name];
  let text = component(source, base);
  text = once(text, `component ${base}:\n`, `component ${name}:\n`, `${base}'s header`);
  text = once(text, after, `${after}    presets: DatePickerPreset[]\n`, `${base}'s value prop`);
  text = once(text, '  slot\n', '', `${base}'s slot`);
  text = once(text, '  view:\n', `${action}  view:\n`, `${base}'s view`);
  const line = text.split('\n').find((l) => l.trim() === 'children');
  const indent = line.slice(0, line.indexOf('children'));
  return once(text, `${line}\n`, row.map((l) => indent + l).join('\n') + '\n', `${base}'s children`);
}

export function presetVariantsMatch(source) {
  return Object.keys(kinds).filter((name) => component(source, name) !== presetVariant(source, name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode] = process.argv.slice(2);
  const path = join(import.meta.dirname, '..', 'src/components/date-picker.contract');
  let source = readFileSync(path, 'utf8');
  if (mode === '--write') {
    for (const name of Object.keys(kinds)) source = source.replace(component(source, name), presetVariant(source, name));
    writeFileSync(path, source);
  } else if (mode === '--check') {
    const stale = presetVariantsMatch(source);
    if (stale.length) throw new Error(`${stale.join(' and ')} differ from what date-picker-presets.mjs makes of DatePicker and DateRangePicker. Run it with --write.`);
  } else {
    throw new Error('Usage: node date-picker-presets.mjs --check|--write');
  }
  console.log('PresetDatePicker and PresetDateRangePicker match DatePicker and DateRangePicker');
}
