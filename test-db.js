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
var db_1 = require("./src/phase1/backend/db");
function runDatabaseTest() {
    return __awaiter(this, void 0, void 0, function () {
        var client, testMessage, insertQuery, insertResult, selectQuery, selectResult, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, db_1.db.connect()];
                case 1:
                    client = _a.sent();
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 6, 7, 9]);
                    console.log("=== Starting Database Test ===");
                    // 1. Optional: Ensure a test table exists for demonstration purposes
                    return [4 /*yield*/, client.query("\n      CREATE TABLE IF NOT EXISTS db_test_logs (\n        id SERIAL PRIMARY KEY,\n        message VARCHAR(255) NOT NULL,\n        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n      );\n    ")];
                case 3:
                    // 1. Optional: Ensure a test table exists for demonstration purposes
                    _a.sent();
                    testMessage = "Test Run at ".concat(new Date().toISOString());
                    insertQuery = "INSERT INTO db_test_logs (message) VALUES ($1) RETURNING *;";
                    return [4 /*yield*/, client.query(insertQuery, [testMessage])];
                case 4:
                    insertResult = _a.sent();
                    console.log("[SUCCESS] Inserted Record:");
                    console.log(insertResult.rows[0]);
                    selectQuery = "SELECT * FROM db_test_logs ORDER BY id DESC LIMIT 5;";
                    return [4 /*yield*/, client.query(selectQuery)];
                case 5:
                    selectResult = _a.sent();
                    console.log("\n[SUCCESS] Retrieved Records (SELECT):");
                    console.table(selectResult.rows);
                    return [3 /*break*/, 9];
                case 6:
                    error_1 = _a.sent();
                    console.error("[ERROR] Database test failed:", error_1);
                    return [3 /*break*/, 9];
                case 7:
                    // Release client back to pool and end pool connection
                    client.release();
                    return [4 /*yield*/, db_1.db.end()];
                case 8:
                    _a.sent();
                    console.log("=== Database Test Complete ===");
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    });
}
runDatabaseTest();
