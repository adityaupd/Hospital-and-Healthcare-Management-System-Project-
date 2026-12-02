const handleRequest = require("../server.js");

module.exports = function handler(req, res) {
    return handleRequest(req, res);
};
