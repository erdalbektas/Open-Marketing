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
Object.defineProperty(exports, "__esModule", { value: true });
exports.FFmpeg = void 0;
exports.addTransition = addTransition;
exports.addAudioWithVolume = addAudioWithVolume;
exports.generateGif = generateGif;
exports.addWatermark = addWatermark;
var child_process_1 = require("child_process");
var util_1 = require("util");
var log_1 = require("../util/log");
var execAsync = (0, util_1.promisify)(child_process_1.exec);
var log = log_1.Log.create({ service: "video.ffmpeg" });
var FFmpeg;
(function (FFmpeg) {
    var cachedPath = null;
    function find() {
        return __awaiter(this, void 0, void 0, function () {
            var candidates, _i, candidates_1, candidate, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (cachedPath)
                            return [2 /*return*/, cachedPath];
                        candidates = ["ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg", "/usr/bin/ffmpeg"];
                        _i = 0, candidates_1 = candidates;
                        _b.label = 1;
                    case 1:
                        if (!(_i < candidates_1.length)) return [3 /*break*/, 6];
                        candidate = candidates_1[_i];
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 4, , 5]);
                        return [4 /*yield*/, execAsync(candidate + " -version", { timeout: 5000 })];
                    case 3:
                        _b.sent();
                        cachedPath = candidate;
                        log.info("found", { path: candidate });
                        return [2 /*return*/, candidate];
                    case 4:
                        _a = _b.sent();
                        return [3 /*break*/, 5];
                    case 5:
                        _i++;
                        return [3 /*break*/, 1];
                    case 6:
                        log.warn("not found");
                        return [2 /*return*/, null];
                }
            });
        });
    }
    FFmpeg.find = find;
    function isAvailable() {
        return __awaiter(this, void 0, void 0, function () {
            var path;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        path = _a.sent();
                        return [2 /*return*/, path !== null];
                }
            });
        });
    }
    FFmpeg.isAvailable = isAvailable;
    function getVersion() {
        return __awaiter(this, void 0, void 0, function () {
            var path, stdout, match, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        path = _b.sent();
                        if (!path)
                            return [2 /*return*/, null];
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 4, , 5]);
                        return [4 /*yield*/, execAsync(path + " -version", { timeout: 5000 })];
                    case 3:
                        stdout = (_b.sent()).stdout;
                        match = stdout.match(/ffmpeg version ([^\s]+)/);
                        return [2 /*return*/, match ? match[1] : null];
                    case 4:
                        _a = _b.sent();
                        return [2 /*return*/, null];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.getVersion = getVersion;
    function installInstructions() {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                if (process.platform === "darwin") {
                    return [2 /*return*/, "Run: brew install ffmpeg"];
                }
                else if (process.platform === "linux") {
                    return [2 /*return*/, "Run: sudo apt install ffmpeg (Debian/Ubuntu) or sudo yum install ffmpeg (RHEL/CentOS)"];
                }
                else if (process.platform === "win32") {
                    return [2 /*return*/, "Download from: https://ffmpeg.org/download.html or use: winget install ffmpeg"];
                }
                return [2 /*return*/, "Download from: https://ffmpeg.org/download.html"];
            });
        });
    }
    FFmpeg.installInstructions = installInstructions;
    function concat(inputFiles, outputPath) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, inputArgs, filterComplex, command, e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        inputArgs = inputFiles.map(function (f) { return "-i \"".concat(f, "\""); }).join(" ");
                        filterComplex = inputFiles.length > 1
                            ? "-filter_complex \"".concat(inputFiles.map(function (_, i) { return "[".concat(i, ":v]"); }).join(""), "concat=n=").concat(inputFiles.length, ":v=1:a=0[outv]\"")
                            : "";
                        command = "".concat(ffmpeg, " -y ").concat(inputArgs, " ").concat(filterComplex, " -c:v libx264 -pix_fmt yuv420p \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 300000 })];
                    case 3:
                        _a.sent();
                        log.info("concat complete", { outputPath: outputPath });
                        return [2 /*return*/, true];
                    case 4:
                        e_1 = _a.sent();
                        log.error("concat failed", { error: e_1 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.concat = concat;
    function trim(inputPath, outputPath, startTime, duration) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, command, e_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -ss ").concat(startTime, " -t ").concat(duration, " -c copy \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 60000 })];
                    case 3:
                        _a.sent();
                        log.info("trim complete", { outputPath: outputPath, startTime: startTime, duration: duration });
                        return [2 /*return*/, true];
                    case 4:
                        e_2 = _a.sent();
                        log.error("trim failed", { error: e_2 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.trim = trim;
    function extractFrame(inputPath, outputPath, timestamp) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, timeArg, command, e_3;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        timeArg = timestamp !== undefined ? "-ss ".concat(timestamp) : "-ss 00:00:00";
                        command = "".concat(ffmpeg, " -y ").concat(timeArg, " -i \"").concat(inputPath, "\" -vframes 1 -q:v 2 \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 30000 })];
                    case 3:
                        _a.sent();
                        log.info("frame extracted", { outputPath: outputPath });
                        return [2 /*return*/, true];
                    case 4:
                        e_3 = _a.sent();
                        log.error("frame extraction failed", { error: e_3 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.extractFrame = extractFrame;
    function getDuration(inputPath) {
        return __awaiter(this, void 0, void 0, function () {
            var ffprobe, command, stdout, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, findProbe()];
                    case 1:
                        ffprobe = _b.sent();
                        if (!ffprobe)
                            return [2 /*return*/, null];
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 4, , 5]);
                        command = "".concat(ffprobe, " -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 \"").concat(inputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 10000 })];
                    case 3:
                        stdout = (_b.sent()).stdout;
                        return [2 /*return*/, parseFloat(stdout.trim())];
                    case 4:
                        _a = _b.sent();
                        return [2 /*return*/, null];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.getDuration = getDuration;
    function getMetadata(inputPath) {
        return __awaiter(this, void 0, void 0, function () {
            var ffprobe, command, stdout, parts, width, height, fps, duration, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, findProbe()];
                    case 1:
                        ffprobe = _b.sent();
                        if (!ffprobe)
                            return [2 /*return*/, null];
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 6, , 7]);
                        command = "".concat(ffprobe, " -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 \"").concat(inputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 10000 })];
                    case 3:
                        stdout = (_b.sent()).stdout;
                        parts = stdout.trim().split(",");
                        if (!(parts.length >= 2)) return [3 /*break*/, 5];
                        width = parseInt(parts[0]);
                        height = parseInt(parts[1]);
                        fps = parts[2] ? eval(parts[2]) : undefined;
                        return [4 /*yield*/, getDuration(inputPath)];
                    case 4:
                        duration = _b.sent();
                        return [2 /*return*/, { width: width, height: height, duration: duration !== null && duration !== void 0 ? duration : undefined, fps: fps }];
                    case 5: return [2 /*return*/, null];
                    case 6:
                        _a = _b.sent();
                        return [2 /*return*/, null];
                    case 7: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.getMetadata = getMetadata;
    function findProbe() {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpegPath;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpegPath = _a.sent();
                        if (!ffmpegPath)
                            return [2 /*return*/, null];
                        return [2 /*return*/, ffmpegPath.replace("ffmpeg", "ffprobe")];
                }
            });
        });
    }
    function resize(inputPath, outputPath, width, height) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, command, e_4;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -vf scale=").concat(width, ":").concat(height, " -c:a copy \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 120000 })];
                    case 3:
                        _a.sent();
                        log.info("resize complete", { outputPath: outputPath, width: width, height: height });
                        return [2 /*return*/, true];
                    case 4:
                        e_4 = _a.sent();
                        log.error("resize failed", { error: e_4 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.resize = resize;
    function addAudio(inputPath, audioPath, outputPath) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, command, e_5;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -i \"").concat(audioPath, "\" -c:v copy -c:a aac -shortest \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 300000 })];
                    case 3:
                        _a.sent();
                        log.info("audio added", { outputPath: outputPath });
                        return [2 /*return*/, true];
                    case 4:
                        e_5 = _a.sent();
                        log.error("add audio failed", { error: e_5 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.addAudio = addAudio;
    function convert(inputPath, outputPath, format) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, command, e_6;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -c:v libx264 -pix_fmt yuv420p \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 300000 })];
                    case 3:
                        _a.sent();
                        log.info("convert complete", { outputPath: outputPath, format: format });
                        return [2 /*return*/, true];
                    case 4:
                        e_6 = _a.sent();
                        log.error("convert failed", { error: e_6 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.convert = convert;
    function changeSpeed(inputPath, outputPath, speed) {
        return __awaiter(this, void 0, void 0, function () {
            var ffmpeg, command, e_7;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, find()];
                    case 1:
                        ffmpeg = _a.sent();
                        if (!ffmpeg) {
                            log.error("ffmpeg not available");
                            return [2 /*return*/, false];
                        }
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, , 5]);
                        command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -filter:v \"setpts=").concat(1 / speed, "*PTS\" -filter:a \"atempo=").concat(speed, "\" \"").concat(outputPath, "\"");
                        return [4 /*yield*/, execAsync(command, { timeout: 300000 })];
                    case 3:
                        _a.sent();
                        log.info("speed changed", { outputPath: outputPath, speed: speed });
                        return [2 /*return*/, true];
                    case 4:
                        e_7 = _a.sent();
                        log.error("speed change failed", { error: e_7 });
                        return [2 /*return*/, false];
                    case 5: return [2 /*return*/];
                }
            });
        });
    }
    FFmpeg.changeSpeed = changeSpeed;
    try {
        var command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -filter:v \"setpts=").concat((1 / speed) * PTS, "\" -filter:a \"atempo=").concat(speed, "\" \"").concat(outputPath, "\"");
        yield execAsync(command, { timeout: 300000 });
        log.info("speed changed", { outputPath: outputPath, speed: speed });
        return true;
    }
    catch (e) {
        log.error("speed change failed", { error: e });
        return false;
    }
})(FFmpeg || (exports.FFmpeg = FFmpeg = {}));
function addTransition(input1, input2, outputPath, transition, duration) {
    return __awaiter(this, void 0, void 0, function () {
        var ffmpeg, filter, command, e_8;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, find()];
                case 1:
                    ffmpeg = _a.sent();
                    if (!ffmpeg) {
                        log.error("ffmpeg not available");
                        return [2 /*return*/, false];
                    }
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    filter = void 0;
                    if (transition === "fade" || transition === "dissolve") {
                        filter = "xfade=transition=fade:duration=".concat(duration, ":offset=0,format=yuv420p");
                    }
                    else if (transition === "wipe") {
                        filter = "xfade=transition=wipeleft:duration=".concat(duration, ":offset=0,format=yuv420p");
                    }
                    else {
                        filter = "xfade=transition=fade:duration=".concat(duration, ":offset=0,format=yuv420p");
                    }
                    command = "".concat(ffmpeg, " -y -i \"").concat(input1, "\" -i \"").concat(input2, "\" -filter_complex \"").concat(filter, "\" \"").concat(outputPath, "\"");
                    return [4 /*yield*/, execAsync(command, { timeout: 120000 })];
                case 3:
                    _a.sent();
                    log.info("transition added", { outputPath: outputPath, transition: transition });
                    return [2 /*return*/, true];
                case 4:
                    e_8 = _a.sent();
                    log.error("transition failed", { error: e_8 });
                    return [2 /*return*/, false];
                case 5: return [2 /*return*/];
            }
        });
    });
}
function addAudioWithVolume(inputPath, audioPath, outputPath, volume) {
    return __awaiter(this, void 0, void 0, function () {
        var ffmpeg, command, e_9;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, find()];
                case 1:
                    ffmpeg = _a.sent();
                    if (!ffmpeg) {
                        log.error("ffmpeg not available");
                        return [2 /*return*/, false];
                    }
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -i \"").concat(audioPath, "\" -filter_complex \"[1:a]volume=").concat(volume, "[a1];[0:a][a1]amix=inputs=2:duration=first[aout]\" -map 0:v -map \"[aout]\" -c:v copy -c:a aac \"").concat(outputPath, "\"");
                    return [4 /*yield*/, execAsync(command, { timeout: 300000 })];
                case 3:
                    _a.sent();
                    log.info("audio with volume added", { outputPath: outputPath, volume: volume });
                    return [2 /*return*/, true];
                case 4:
                    e_9 = _a.sent();
                    log.error("add audio with volume failed", { error: e_9 });
                    return [2 /*return*/, false];
                case 5: return [2 /*return*/];
            }
        });
    });
}
function generateGif(inputPath_1, outputPath_1) {
    return __awaiter(this, arguments, void 0, function (inputPath, outputPath, fps, width) {
        var ffmpeg, command, e_10;
        if (fps === void 0) { fps = 15; }
        if (width === void 0) { width = 480; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, find()];
                case 1:
                    ffmpeg = _a.sent();
                    if (!ffmpeg) {
                        log.error("ffmpeg not available");
                        return [2 /*return*/, false];
                    }
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -vf \"fps=").concat(fps, ",scale=").concat(width, ":-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse\" -loop 0 \"").concat(outputPath, "\"");
                    return [4 /*yield*/, execAsync(command, { timeout: 180000 })];
                case 3:
                    _a.sent();
                    log.info("gif generated", { outputPath: outputPath });
                    return [2 /*return*/, true];
                case 4:
                    e_10 = _a.sent();
                    log.error("gif generation failed", { error: e_10 });
                    return [2 /*return*/, false];
                case 5: return [2 /*return*/];
            }
        });
    });
}
function addWatermark(inputPath_1, watermarkPath_1, outputPath_1) {
    return __awaiter(this, arguments, void 0, function (inputPath, watermarkPath, outputPath, position) {
        var ffmpeg, overlay, command, e_11;
        if (position === void 0) { position = "bottom-right"; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, find()];
                case 1:
                    ffmpeg = _a.sent();
                    if (!ffmpeg) {
                        log.error("ffmpeg not available");
                        return [2 /*return*/, false];
                    }
                    switch (position) {
                        case "top-left":
                            overlay = "10:10";
                            break;
                        case "top-right":
                            overlay = "W-w-10:10";
                            break;
                        case "bottom-left":
                            overlay = "10:H-h-10";
                            break;
                        case "bottom-right":
                            overlay = "W-w-10:H-h-10";
                            break;
                        default:
                            overlay = "W-w-10:H-h-10";
                    }
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    command = "".concat(ffmpeg, " -y -i \"").concat(inputPath, "\" -i \"").concat(watermarkPath, "\" -filter_complex \"overlay=").concat(overlay, "\" \"").concat(outputPath, "\"");
                    return [4 /*yield*/, execAsync(command, { timeout: 180000 })];
                case 3:
                    _a.sent();
                    log.info("watermark added", { outputPath: outputPath, position: position });
                    return [2 /*return*/, true];
                case 4:
                    e_11 = _a.sent();
                    log.error("watermark failed", { error: e_11 });
                    return [2 /*return*/, false];
                case 5: return [2 /*return*/];
            }
        });
    });
}
