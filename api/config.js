'use strict';
const u = require('../lib/util');
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Only booleans are exposed, never keys.
  return u.send(res, 200, { llm: u.llmReady(), mail: u.smtpReady() });
};
