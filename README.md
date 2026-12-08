# Dynacat browser extension

[简体中文](README.zh.md)

This extension displays your self-hosted [Dynacat](https://github.com/Panonim/dynacat) dashboard in new tabs on desktop browsers. You can still enter a URL or search in the address bar.

## Install the extension

1. Download the package for your browser from [GitHub Releases](https://github.com/pzehrel/dynacat-browser-extension/releases).

   | Browser | Package | Extension management page |
   | --- | --- | --- |
   | Chrome | Chromium | `chrome://extensions` |
   | Edge | Chromium | `edge://extensions` |
   | Brave | Chromium | `brave://extensions` |
   | Vivaldi | Chromium | `vivaldi://extensions` |
   | Firefox 128 or later | Gecko | `about:debugging#/runtime/this-firefox` |

2. Open the extension management page for your browser.
3. Load the extension.

   - In Chrome, Edge, Brave, or Vivaldi, extract the ZIP file. Enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.

     In Vivaldi, open **Tabs** in Settings and turn on **Controlled by Extension** under **New Tab Page**. [Vivaldi Help](https://help.vivaldi.com/desktop/appearance-customization/extensions/#third-party)

   - In Firefox, click **Load Temporary Add-on** and select the ZIP file. [Firefox temporary installation](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

     Load the extension again after restarting Firefox. Permanent installation in the release version of Firefox requires a Mozilla-signed `.xpi` file. [Mozilla signing documentation](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)

## Connect to Dynacat

Check that you can open the dashboard in your browser. You or your server administrator will need to edit the Dynacat configuration. [Dynacat installation guide](https://github.com/Panonim/dynacat#installation)

1. Open Dynacat from the browser toolbar's extensions menu and click **Copy extension address**. In Firefox, the settings open in a separate tab.
2. Replace the address after `-` in the example with the full address you copied. Add the entry to `server.allowed-embed-hosts` in `dynacat.yml` and keep any existing entries. Save the file and reload the Dynacat configuration. Firefox extension addresses start with `moz-extension://`.

   ```yaml
   server:
     allowed-embed-hosts:
       - chrome-extension://<your extension ID>
   ```

3. Enter the **Server address** in Dynacat Settings, for example `https://dashboard.example.com:8443/dynacat`. Include `http://` or `https://` and keep the port and path prefix if your server uses them. Click **Save** and grant access when prompted.

   Firefox grants access to all ports for the scheme and hostname you entered. The new tab loads the full address you entered.

4. Open a new tab with `Ctrl+T`, or `⌘+T` on macOS. Keep the change if prompted.

## Troubleshooting

- **The new tab is blank.** Open the server address directly in your browser. If the dashboard opens, check that `server.allowed-embed-hosts` contains the full extension address you copied.
- **The sign-in page fails to load.** Open the server address directly and sign in. Then refresh the new tab.
- **The new tab says access is required.** Open Dynacat Settings, save the server address again, and grant access.

## License

This extension is licensed under the [MIT License](https://opensource.org/license/mit).
