module.exports = function (req, res) {
  req.query = { ...(req.query || {}), bot: 'keepclip' };
  return require('../../interactions.js')(req, res);
};
