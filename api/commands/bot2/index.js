module.exports = function (req, res) {
  req.query = { ...(req.query || {}), bot: 'stacker' };
  return require('../../interactions.js')(req, res);
};
