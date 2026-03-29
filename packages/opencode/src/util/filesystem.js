"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __await = (this && this.__await) || function (v) { return this instanceof __await ? (this.v = v, this) : new __await(v); }
var __asyncGenerator = (this && this.__asyncGenerator) || function (thisArg, _arguments, generator) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var g = generator.apply(thisArg, _arguments || []), i, q = [];
    return i = Object.create((typeof AsyncIterator === "function" ? AsyncIterator : Object).prototype), verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function () { return this; }, i;
    function awaitReturn(f) { return function (v) { return Promise.resolve(v).then(f, reject); }; }
    function verb(n, f) { if (g[n]) { i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; if (f) i[n] = f(i[n]); } }
    function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
    function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
    function fulfill(value) { resume("next", value); }
    function reject(value) { resume("throw", value); }
    function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Filesystem = void 0;
var promises_1 = require("fs/promises");
var fs_1 = require("fs");
var mime_types_1 = require("mime-types");
var fs_2 = require("fs");
var path_1 = require("path");
var stream_1 = require("stream");
var promises_2 = require("stream/promises");
var glob_1 = require("./glob");
var Filesystem;
(function (Filesystem) {
    // Fast sync version for metadata checks
    function exists(p) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, (0, fs_1.existsSync)(p)];
            });
        });
    }
    Filesystem.exists = exists;
    function isDir(p) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                try {
                    return [2 /*return*/, (0, fs_1.statSync)(p).isDirectory()];
                }
                catch (_b) {
                    return [2 /*return*/, false];
                }
                return [2 /*return*/];
            });
        });
    }
    Filesystem.isDir = isDir;
    function stat(p) {
        var _a;
        return (_a = (0, fs_1.statSync)(p, { throwIfNoEntry: false })) !== null && _a !== void 0 ? _a : undefined;
    }
    Filesystem.stat = stat;
    function size(p) {
        return __awaiter(this, void 0, void 0, function () {
            var s;
            var _a, _b;
            return __generator(this, function (_c) {
                s = (_b = (_a = stat(p)) === null || _a === void 0 ? void 0 : _a.size) !== null && _b !== void 0 ? _b : 0;
                return [2 /*return*/, typeof s === "bigint" ? Number(s) : s];
            });
        });
    }
    Filesystem.size = size;
    function readText(p) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, (0, promises_1.readFile)(p, "utf-8")];
            });
        });
    }
    Filesystem.readText = readText;
    function readJson(p) {
        return __awaiter(this, void 0, void 0, function () {
            var _a, _b;
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        _b = (_a = JSON).parse;
                        return [4 /*yield*/, (0, promises_1.readFile)(p, "utf-8")];
                    case 1: return [2 /*return*/, _b.apply(_a, [_c.sent()])];
                }
            });
        });
    }
    Filesystem.readJson = readJson;
    function readBytes(p) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, (0, promises_1.readFile)(p)];
            });
        });
    }
    Filesystem.readBytes = readBytes;
    function readArrayBuffer(p) {
        return __awaiter(this, void 0, void 0, function () {
            var buf;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, (0, promises_1.readFile)(p)];
                    case 1:
                        buf = _a.sent();
                        return [2 /*return*/, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)];
                }
            });
        });
    }
    Filesystem.readArrayBuffer = readArrayBuffer;
    function isEnoent(e) {
        return typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT";
    }
    function write(p, content, mode) {
        return __awaiter(this, void 0, void 0, function () {
            var e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 5, , 12]);
                        if (!mode) return [3 /*break*/, 2];
                        return [4 /*yield*/, (0, promises_1.writeFile)(p, content, { mode: mode })];
                    case 1:
                        _a.sent();
                        return [3 /*break*/, 4];
                    case 2: return [4 /*yield*/, (0, promises_1.writeFile)(p, content)];
                    case 3:
                        _a.sent();
                        _a.label = 4;
                    case 4: return [3 /*break*/, 12];
                    case 5:
                        e_1 = _a.sent();
                        if (!isEnoent(e_1)) return [3 /*break*/, 11];
                        return [4 /*yield*/, (0, promises_1.mkdir)((0, path_1.dirname)(p), { recursive: true })];
                    case 6:
                        _a.sent();
                        if (!mode) return [3 /*break*/, 8];
                        return [4 /*yield*/, (0, promises_1.writeFile)(p, content, { mode: mode })];
                    case 7:
                        _a.sent();
                        return [3 /*break*/, 10];
                    case 8: return [4 /*yield*/, (0, promises_1.writeFile)(p, content)];
                    case 9:
                        _a.sent();
                        _a.label = 10;
                    case 10: return [2 /*return*/];
                    case 11: throw e_1;
                    case 12: return [2 /*return*/];
                }
            });
        });
    }
    Filesystem.write = write;
    function writeJson(p, data, mode) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, write(p, JSON.stringify(data, null, 2), mode)];
            });
        });
    }
    Filesystem.writeJson = writeJson;
    function writeStream(p, stream, mode) {
        return __awaiter(this, void 0, void 0, function () {
            var dir, nodeStream, writeStream;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        dir = (0, path_1.dirname)(p);
                        if (!!(0, fs_1.existsSync)(dir)) return [3 /*break*/, 2];
                        return [4 /*yield*/, (0, promises_1.mkdir)(dir, { recursive: true })];
                    case 1:
                        _a.sent();
                        _a.label = 2;
                    case 2:
                        nodeStream = stream instanceof ReadableStream ? stream_1.Readable.fromWeb(stream) : stream;
                        writeStream = (0, fs_1.createWriteStream)(p);
                        return [4 /*yield*/, (0, promises_2.pipeline)(nodeStream, writeStream)];
                    case 3:
                        _a.sent();
                        if (!mode) return [3 /*break*/, 5];
                        return [4 /*yield*/, (0, promises_1.chmod)(p, mode)];
                    case 4:
                        _a.sent();
                        _a.label = 5;
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    Filesystem.writeStream = writeStream;
    function mimeType(p) {
        return (0, mime_types_1.lookup)(p) || "application/octet-stream";
    }
    Filesystem.mimeType = mimeType;
    /**
     * On Windows, normalize a path to its canonical casing using the filesystem.
     * This is needed because Windows paths are case-insensitive but LSP servers
     * may return paths with different casing than what we send them.
     */
    function normalizePath(p) {
        if (process.platform !== "win32")
            return p;
        try {
            return fs_2.realpathSync.native(p);
        }
        catch (_a) {
            return p;
        }
    }
    Filesystem.normalizePath = normalizePath;
    // We cannot rely on path.resolve() here because git.exe may come from Git Bash, Cygwin, or MSYS2, so we need to translate these paths at the boundary.
    // Also resolves symlinks so that callers using the result as a cache key
    // always get the same canonical path for a given physical directory.
    function resolve(p) {
        var resolved = (0, path_1.resolve)(windowsPath(p));
        try {
            return normalizePath((0, fs_2.realpathSync)(resolved));
        }
        catch (e) {
            if (isEnoent(e))
                return normalizePath(resolved);
            throw e;
        }
    }
    Filesystem.resolve = resolve;
    function windowsPath(p) {
        if (process.platform !== "win32")
            return p;
        return (p
            .replace(/^\/([a-zA-Z]):(?:[\\/]|$)/, function (_, drive) { return "".concat(drive.toUpperCase(), ":/"); })
            // Git Bash for Windows paths are typically /<drive>/...
            .replace(/^\/([a-zA-Z])(?:\/|$)/, function (_, drive) { return "".concat(drive.toUpperCase(), ":/"); })
            // Cygwin git paths are typically /cygdrive/<drive>/...
            .replace(/^\/cygdrive\/([a-zA-Z])(?:\/|$)/, function (_, drive) { return "".concat(drive.toUpperCase(), ":/"); })
            // WSL paths are typically /mnt/<drive>/...
            .replace(/^\/mnt\/([a-zA-Z])(?:\/|$)/, function (_, drive) { return "".concat(drive.toUpperCase(), ":/"); }));
    }
    Filesystem.windowsPath = windowsPath;
    function overlaps(a, b) {
        var relA = (0, path_1.relative)(a, b);
        var relB = (0, path_1.relative)(b, a);
        return !relA || !relA.startsWith("..") || !relB || !relB.startsWith("..");
    }
    Filesystem.overlaps = overlaps;
    function contains(parent, child) {
        return !(0, path_1.relative)(parent, child).startsWith("..");
    }
    Filesystem.contains = contains;
    function findUp(target, start, stop) {
        return __awaiter(this, void 0, void 0, function () {
            var current, result, search, parent_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        current = start;
                        result = [];
                        _a.label = 1;
                    case 1:
                        if (!true) return [3 /*break*/, 3];
                        search = (0, path_1.join)(current, target);
                        return [4 /*yield*/, exists(search)];
                    case 2:
                        if (_a.sent())
                            result.push(search);
                        if (stop === current)
                            return [3 /*break*/, 3];
                        parent_1 = (0, path_1.dirname)(current);
                        if (parent_1 === current)
                            return [3 /*break*/, 3];
                        current = parent_1;
                        return [3 /*break*/, 1];
                    case 3: return [2 /*return*/, result];
                }
            });
        });
    }
    Filesystem.findUp = findUp;
    function up(options) {
        return __asyncGenerator(this, arguments, function up_1() {
            var targets, start, stop, current, _i, targets_1, target, search, parent_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        targets = options.targets, start = options.start, stop = options.stop;
                        current = start;
                        _a.label = 1;
                    case 1:
                        if (!true) return [3 /*break*/, 8];
                        _i = 0, targets_1 = targets;
                        _a.label = 2;
                    case 2:
                        if (!(_i < targets_1.length)) return [3 /*break*/, 7];
                        target = targets_1[_i];
                        search = (0, path_1.join)(current, target);
                        return [4 /*yield*/, __await(exists(search))];
                    case 3:
                        if (!_a.sent()) return [3 /*break*/, 6];
                        return [4 /*yield*/, __await(search)];
                    case 4: return [4 /*yield*/, _a.sent()];
                    case 5:
                        _a.sent();
                        _a.label = 6;
                    case 6:
                        _i++;
                        return [3 /*break*/, 2];
                    case 7:
                        if (stop === current)
                            return [3 /*break*/, 8];
                        parent_2 = (0, path_1.dirname)(current);
                        if (parent_2 === current)
                            return [3 /*break*/, 8];
                        current = parent_2;
                        return [3 /*break*/, 1];
                    case 8: return [2 /*return*/];
                }
            });
        });
    }
    Filesystem.up = up;
    function globUp(pattern, start, stop) {
        return __awaiter(this, void 0, void 0, function () {
            var current, result, matches, _a, parent_3;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        current = start;
                        result = [];
                        _b.label = 1;
                    case 1:
                        if (!true) return [3 /*break*/, 6];
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 4, , 5]);
                        return [4 /*yield*/, glob_1.Glob.scan(pattern, {
                                cwd: current,
                                absolute: true,
                                include: "file",
                                dot: true,
                            })];
                    case 3:
                        matches = _b.sent();
                        result.push.apply(result, matches);
                        return [3 /*break*/, 5];
                    case 4:
                        _a = _b.sent();
                        return [3 /*break*/, 5];
                    case 5:
                        if (stop === current)
                            return [3 /*break*/, 6];
                        parent_3 = (0, path_1.dirname)(current);
                        if (parent_3 === current)
                            return [3 /*break*/, 6];
                        current = parent_3;
                        return [3 /*break*/, 1];
                    case 6: return [2 /*return*/, result];
                }
            });
        });
    }
    Filesystem.globUp = globUp;
})(Filesystem || (exports.Filesystem = Filesystem = {}));
