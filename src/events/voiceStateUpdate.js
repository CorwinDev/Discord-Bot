const { onVoiceStateUpdate } = require('../database/activity');

module.exports = {
  name: 'voiceStateUpdate',
  async execute(oldState, newState) {
    await onVoiceStateUpdate(oldState, newState);
  }
};