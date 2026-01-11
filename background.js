// Background service worker
console.log("Background script running");

chrome.runtime.onInstalled.addListener(() => {
  console.log("Extension installed");
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.url.includes("web.whatsapp.com")) {
    chrome.tabs.sendMessage(tab.id, { action: "TOGGLE_UI" });
  } else {
    console.log("Not on WhatsApp Web");
  }
});
