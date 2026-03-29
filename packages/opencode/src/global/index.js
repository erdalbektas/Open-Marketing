"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Global = void 0;
var promises_1 = require("fs/promises");
var xdg_basedir_1 = require("xdg-basedir");
var path_1 = require("path");
var os_1 = require("os");
var filesystem_1 = require("../util/filesystem");
var app = "opencode";
var data = path_1.default.join(xdg_basedir_1.xdgData, app);
var cache = path_1.default.join(xdg_basedir_1.xdgCache, app);
var config = path_1.default.join(xdg_basedir_1.xdgConfig, app);
var state = path_1.default.join(xdg_basedir_1.xdgState, app);
var Global;
(function (Global) {
    Global.Path = {
        // Allow override via OPENCODE_TEST_HOME for test isolation
        get home() {
            return process.env.OPENCODE_TEST_HOME || os_1.default.homedir();
        },
        data: data,
        bin: path_1.default.join(data, "bin"),
        log: path_1.default.join(data, "log"),
        cache: cache,
        config: config,
        state: state,
    };
})(Global || (exports.Global = Global = {}));
await Promise.all([
    promises_1.default.mkdir(Global.Path.data, { recursive: true }),
    promises_1.default.mkdir(Global.Path.config, { recursive: true }),
    promises_1.default.mkdir(Global.Path.state, { recursive: true }),
    promises_1.default.mkdir(Global.Path.log, { recursive: true }),
    promises_1.default.mkdir(Global.Path.bin, { recursive: true }),
]);
var CACHE_VERSION = "21";
var version = await filesystem_1.Filesystem.readText(path_1.default.join(Global.Path.cache, "version")).catch(function () { return "0"; });
if (version !== CACHE_VERSION) {
    try {
        var contents = await promises_1.default.readdir(Global.Path.cache);
        await Promise.all(contents.map(function (item) {
            return promises_1.default.rm(path_1.default.join(Global.Path.cache, item), {
                recursive: true,
                force: true,
            });
        }));
    }
    catch (e) { }
    await filesystem_1.Filesystem.write(path_1.default.join(Global.Path.cache, "version"), CACHE_VERSION);
}
