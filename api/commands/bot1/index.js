module.exports = async function (_req, res) {
  res.status(200).json({ bot: 1, name: 'Keepclip', commands: ['keepclip'] });
};
