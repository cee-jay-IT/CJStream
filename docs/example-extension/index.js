// Example CJ Stream extension.
// Return a list of sources for the requested media.
module.exports = {
  async getSources({ kind, id, title, season, episode, sdk }) {
    sdk.log(`requested ${kind} ${title} (${id}) s${season} e${episode}`);
    return [
      {
        label: "Example Embed",
        url: `https://example.com/embed/${kind}/${id}`,
      },
      // Direct streams play in the built-in player:
      // { label: "Example HLS", url: "https://example.com/master.m3u8", referer: "https://example.com" },
    ];
  },
};
