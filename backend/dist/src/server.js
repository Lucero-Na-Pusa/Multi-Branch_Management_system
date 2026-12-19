"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const database_js_1 = __importDefault(require("./config/database.js"));
const app = (0, express_1.default)();
const PORT = 3000;
app.use(express_1.default.json());
app.get("/", (_req, res) => {
    res.send("Multi-Branch Queue Management API is running!");
});
app.get("/health", async (_req, res) => {
    try {
        await database_js_1.default.$connect();
        res.json({ status: "OK", database: "Connected" });
    }
    catch {
        res.status(500).json({ status: "Error", database: "Disconnected" });
    }
});
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
