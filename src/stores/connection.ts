import { atom } from "nanostores";
import Apis from "@/bts/ws/ApiInstances";

export type ConnectionStatus = "open" | "closed" | "error" | "reconnect" | "unknown";

export const $connectionStatus = atom<ConnectionStatus>("unknown");

let initialized = false;

// @lat: [[stores#Node and connection stores]]
export function initConnectionStatus() {
  if (initialized) return;
  initialized = true;
  try {
    Apis.setRpcConnectionStatusCallback((status) => {
      $connectionStatus.set(status as ConnectionStatus);
    });
    // also listen to online/offline
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => $connectionStatus.set("open"));
      window.addEventListener("offline", () => $connectionStatus.set("closed"));
    }
  } catch (e) {
    console.log("initConnectionStatus error", e);
  }
}
