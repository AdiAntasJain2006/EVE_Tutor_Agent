import { localDev, vercelOidc } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";

// Controls who can send messages to the agent.
// localDev() allows the terminal UI / `eve dev`;
// vercelOidc() allows callers using this Vercel project's OIDC identity in deployment.
export default eveChannel({
  auth: [vercelOidc(), localDev()],
});
