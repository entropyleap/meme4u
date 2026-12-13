import { createMemeServer } from './app.js';
import { isSiteCaptionEnabled, isSiteImageEnabled, loadConfig } from './config.js';

const config = loadConfig();
const server = createMemeServer({ config });

server.listen(config.port, config.host, () => {
  console.log(
    `[meme4u] listening on http://${config.host}:${config.port} (siteCaption=${isSiteCaptionEnabled(config)}, siteImage=${isSiteImageEnabled(config)})`,
  );
});
