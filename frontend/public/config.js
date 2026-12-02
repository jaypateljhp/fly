(function () {
  // In GitHub Codespaces each forwarded port gets its own host, e.g.
  // https://<codespace-name>-5173.app.github.dev. A plain "localhost:4000"
  // baked into the page would point the browser at the viewer's own machine,
  // not the Codespace, so derive the backend/video URLs from the page's own
  // host when it matches that pattern; otherwise fall back to localhost.
  function forwardedUrl(port) {
    var host = window.location.hostname;
    var match = host.match(/^(.*)-\d+\.(app\.github\.dev|githubpreview\.dev)$/);
    if (!match) return null;
    return window.location.protocol + '//' + match[1] + '-' + port + '.' + match[2];
  }

  window.__config = {
    apiUrl: forwardedUrl(4000) || 'http://localhost:4000',
    whepUrl: forwardedUrl(8889) || 'http://localhost:8889',
    orgId: 'flytbase',
    mapTiles: 'google',
    mapTerrain: 'world',
    ionToken: '',
  };
})();
