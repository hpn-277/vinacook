import { Redirect } from "expo-router";

/** vinacook://auth is Zalo sign-in's way back; signInWithZalo reads it, and the router only needs somewhere to land. */
export default function ZaloReturn() {
  return <Redirect href="/" />;
}
