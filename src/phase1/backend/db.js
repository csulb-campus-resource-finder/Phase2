"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
// Imports the Pool class from the 'pg' (node-postgres) library for managing database connection pools.
var pg_1 = require("pg");
// Imports the dotenv library to load environment variables from a .env file into Node.js.
var dotenv_1 = require("dotenv");
// Loads environment variables from the local .env file into process.env.
dotenv_1.default.config();
// Configure pool with proper SSL settings for NeonDB
exports.db = new pg_1.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false // Required for secure NeonDB TLS handshakes
    }
});
// Listens for the 'connect' event emitted when a new client connects to the PostgreSQL database.
exports.db.on('connect', function () {
    // Logs a success message to the console when a database connection is established.
    console.log('Connected to the PostgreSQL database successfully.');
});
// Listens for the 'error' event emitted when an idle database client encounters an unexpected error.
exports.db.on('error', function (err) {
    // Logs the unexpected idle database client error to the console.
    console.error('Unexpected error on idle database client', err);
    // Terminates the Node.js process with a failure code (-1) to prevent unstable app behavior.
    process.exit(-1);
});
