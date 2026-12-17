// Generated: the grant admission of a page that admits nothing (LLP 1047.002 D3). Every set is the empty set the compiler normalized.
const EMPTY = /* @__PURE__ */ Object.freeze({ ...{"version":1,"entries":[],"error":null,"seal":"74683c7cc22e0beb"}, entries: /* @__PURE__ */ Object.freeze([]) });
export const admitsFetchHop = () => false;
export const admitsNetwork = () => false;
export const admitsSecret = () => false;
export const admittingGrant = () => null;
export const bundledAsset = function bundledAsset(path, initial, target) {
  if (target !== void 0) {
    const prefix = initial.slice(0, -path.length);
    if (!initial.endsWith(path) || !target.startsWith(prefix + "/assets/"))
      return !1;
    path = target.slice(prefix.length);
  }
  return typeof path === "string" && /^\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/.test(path);
};
export const coversPath = () => false;
export const createGrantSet = () => EMPTY;
export const fetchConnectSrc = () => null;
export const grantError = () => null;
export const grantWords = (value) => String(value).split(/\p{White_Space}+/u).filter(Boolean);
export const hasGrant = () => false;
export const isSelfGrant = () => false;
export const keepaliveRefusal = function keepaliveRefusal(req, url = req.url ?? "") {
  if (!req.keepalive)
    return null;
  if (req.storage != null || req.canvas || req.surface || req.listen || ["exact-native:", "exact-auth:", "exact-share-ack:", "exact-process:"].includes(url))
    return "keepalive: only HTTP takes keepalive";
  if (req.stream || req.socket || req.bytes || req.streamOpen || req.upload || req.longPoll)
    return "keepalive: a stream cannot use keepalive";
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:/i.test(url))
    return "keepalive: only HTTP takes keepalive";
  if (req.bodyFrom != null)
    return "keepalive: cannot be combined with exactBodyFrom";
  if (req.bodyTo != null)
    return "keepalive: cannot be combined with exactBodyTo";
  if ((req.raw?.byteLength ?? req.bodyBytes?.byteLength ?? (typeof req.body === "string" && req.body ? req.body.length > 65536 ? req.body.length : new TextEncoder().encode(req.body).byteLength : 0)) > 65536)
    return "keepalive: request body exceeds 64 KiB";
  return null;
};
export const knownFolderPath = (path) => typeof path === "string" && /^(desktop|documents|downloads|music|pictures|videos|screenshots):\//.test(path);
export const rawGrantText = () => '';
export const sameGrantDeclaration = (set, source) => typeof source === 'string';
export const sameOriginRequest = request => request;
export const scopedGrantSet = () => EMPTY;
export const selfWithoutPage = () => false;
export const socketProtocols = (value) => { if (value === undefined) return []; throw new TypeError('exactProtocols: no grant admits a WebSocket stream'); };
export const timeoutRefusal = function timeoutRefusal(req, url = req.url ?? "") {
  if (req.idleTimeoutMs !== void 0) {
    if (!Number.isInteger(req.idleTimeoutMs) || req.idleTimeoutMs < 1 || req.idleTimeoutMs > 3600000)
      return "an idle timeout must be 1 to 3600000 ms";
    if (!req.stream || req.storage != null || req.canvas || req.surface || req.longPoll || req.upload || /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(wss?|https?):/i.test(url))
      return "only a WebSocket, event or byte stream takes an idle timeout";
  }
  if (req.timeoutMs !== void 0) {
    if (!Number.isInteger(req.timeoutMs) || req.timeoutMs < 1 || req.timeoutMs > 3600000)
      return "a request timeout must be 1 to 3600000 ms";
    if (req.stream && !req.upload)
      return "a stream has no timeout";
    if (req.storage != null || req.canvas || req.surface || ["exact-native:", "exact-auth:", "exact-share-ack:"].includes(url))
      return "only HTTP takes a timeout";
  }
  return null;
};
export const trimGrant = (value) => String(value).replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
export const unionGrantSets = () => EMPTY;
export { isCloudMetadata, isLocalNetwork, isLoopback } from './grant-network.js';