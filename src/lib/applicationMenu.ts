import { app, Menu } from "electron";
import type { BrowserWindow, MenuItemConstructorOptions } from "electron";

// @lat: [[app-shell#Application menu]]
/**
 * For configuring the electron window menu.
 * Labels may be overridden with localized strings sent from the renderer
 * (keys match the `menu_*` entries in each locale's PageTitles.json).
 */
export function initApplicationMenu(
  mainWindow: BrowserWindow,
  labels: Record<string, string> = {}
): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: labels.menu_view || "View",
      submenu: [
        {
          label: labels.menu_send_to_tray || "Send to tray",
          click() {
            mainWindow.minimize();
          },
        },
        { label: labels.menu_reload || "Reload", role: "reload" },
        { label: labels.menu_dev_tools || "Dev tools", role: "toggleDevTools" },
      ],
    },
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
