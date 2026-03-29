"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.Log = void 0;
var path_1 = require("path");
var promises_1 = require("fs/promises");
var fs_1 = require("fs");
var global_1 = require("../global");
var zod_1 = require("zod");
var glob_1 = require("./glob");
var Log;
(function (Log) {
    Log.Level = zod_1.default.enum(["DEBUG", "INFO", "WARN", "ERROR"]).meta({ ref: "LogLevel", description: "Log level" });
    var levelPriority = {
        DEBUG: 0,
        INFO: 1,
        WARN: 2,
        ERROR: 3,
    };
    var level = "INFO";
    function shouldLog(input) {
        return levelPriority[input] >= levelPriority[level];
    }
    var loggers = new Map();
    Log.Default = create({ service: "default" });
    var logpath = "";
    function file() {
        return logpath;
    }
    Log.file = file;
    var write = function (msg) {
        process.stderr.write(msg);
        return msg.length;
    };
    function init(options) {
        return __awaiter(this, void 0, void 0, function () {
            var stream;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (options.level)
                            level = options.level;
                        cleanup(global_1.Global.Path.log);
                        if (options.print)
                            return [2 /*return*/];
                        logpath = path_1.default.join(global_1.Global.Path.log, options.dev ? "dev.log" : new Date().toISOString().split(".")[0].replace(/:/g, "") + ".log");
                        return [4 /*yield*/, promises_1.default.truncate(logpath).catch(function () { })];
                    case 1:
                        _a.sent();
                        stream = (0, fs_1.createWriteStream)(logpath, { flags: "a" });
                        write = function (msg) { return __awaiter(_this, void 0, void 0, function () {
                            return __generator(this, function (_a) {
                                return [2 /*return*/, new Promise(function (resolve, reject) {
                                        stream.write(msg, function (err) {
                                            if (err)
                                                reject(err);
                                            else
                                                resolve(msg.length);
                                        });
                                    })];
                            });
                        }); };
                        return [2 /*return*/];
                }
            });
        });
    }
    Log.init = init;
    function cleanup(dir) {
        return __awaiter(this, void 0, void 0, function () {
            var files, filesToDelete;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, glob_1.Glob.scan("????-??-??T??????.log", {
                            cwd: dir,
                            absolute: true,
                            include: "file",
                        })];
                    case 1:
                        files = _a.sent();
                        if (files.length <= 5)
                            return [2 /*return*/];
                        filesToDelete = files.slice(0, -10);
                        return [4 /*yield*/, Promise.all(filesToDelete.map(function (file) { return promises_1.default.unlink(file).catch(function () { }); }))];
                    case 2:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    }
    function formatError(error, depth) {
        if (depth === void 0) { depth = 0; }
        var result = error.message;
        return error.cause instanceof Error && depth < 10
            ? result + " Caused by: " + formatError(error.cause, depth + 1)
            : result;
    }
    var last = Date.now();
    function create(tags) {
        tags = tags || {};
        var service = tags["service"];
        if (service && typeof service === "string") {
            var cached = loggers.get(service);
            if (cached) {
                return cached;
            }
        }
        function build(message, extra) {
            var prefix = Object.entries(__assign(__assign({}, tags), extra))
                .filter(function (_a) {
                var _ = _a[0], value = _a[1];
                return value !== undefined && value !== null;
            })
                .map(function (_a) {
                var key = _a[0], value = _a[1];
                var prefix = "".concat(key, "=");
                if (value instanceof Error)
                    return prefix + formatError(value);
                if (typeof value === "object")
                    return prefix + JSON.stringify(value);
                return prefix + value;
            })
                .join(" ");
            var next = new Date();
            var diff = next.getTime() - last;
            last = next.getTime();
            return [next.toISOString().split(".")[0], "+" + diff + "ms", prefix, message].filter(Boolean).join(" ") + "\n";
        }
        var result = {
            debug: function (message, extra) {
                if (shouldLog("DEBUG")) {
                    write("DEBUG " + build(message, extra));
                }
            },
            info: function (message, extra) {
                if (shouldLog("INFO")) {
                    write("INFO  " + build(message, extra));
                }
            },
            error: function (message, extra) {
                if (shouldLog("ERROR")) {
                    write("ERROR " + build(message, extra));
                }
            },
            warn: function (message, extra) {
                if (shouldLog("WARN")) {
                    write("WARN  " + build(message, extra));
                }
            },
            tag: function (key, value) {
                if (tags)
                    tags[key] = value;
                return result;
            },
            clone: function () {
                return Log.create(__assign({}, tags));
            },
            time: function (message, extra) {
                var _a;
                var now = Date.now();
                result.info(message, __assign({ status: "started" }, extra));
                function stop() {
                    result.info(message, __assign({ status: "completed", duration: Date.now() - now }, extra));
                }
                return _a = {
                        stop: stop
                    },
                    _a[Symbol.dispose] = function () {
                        stop();
                    },
                    _a;
            },
        };
        if (service && typeof service === "string") {
            loggers.set(service, result);
        }
        return result;
    }
    Log.create = create;
})(Log || (exports.Log = Log = {}));
