module.exports = async function (_req, res) {
  res.status(200).json({ bot: 2, name: 'Keepclip Stacker', commands: ['fanselect', 'help'] });
};
