/**
 * Convert a one-based position from /music queue into an upcoming-track index.
 * Kazagumo's queue size excludes the track that is currently playing.
 */
module.exports = (position, size) => {
  if (!Number.isInteger(position) || position < 1 || position > size) return -1;
  return position - 1;
};
