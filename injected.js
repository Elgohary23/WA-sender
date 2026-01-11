// Injected Script (Runs in Page Context)
console.log('WA Sender: Injected Script Loaded');

window.WPP_WEBPACK_READY = false;

// Wait for WPP to be ready
const checkWPP = setInterval(() => {
    if (window.WPP && window.WPP.webpack && window.WPP.webpack.isFullReady) {
        clearInterval(checkWPP);
        window.WPP_WEBPACK_READY = true;
        console.log('WA Sender: WPP is Ready');
        window.postMessage({ type: 'WPP_READY' }, '*');
    }
}, 1000);

// Listen for commands from Content Script
window.addEventListener('message', async (event) => {
    if (event.source !== window) return;

    const { type, payload } = event.data;

    if (type === 'START_SENDING') {
        processQueue(payload, event.data.attachment);
    }
});

async function processQueue(dataArray, globalAttachment) {
    if (!window.WPP_WEBPACK_READY) {
        window.postMessage({ type: 'UPDATE_STATUS', payload: { status: 'WhatsApp not ready yet. Please wait.' } }, '*');
        return;
    }

    let successCount = 0;
    let failCount = 0;
    let lastDelaySeconds = 0;

    for (let i = 0; i < dataArray.length; i++) {
        const item = dataArray[i];

        // Data is now standardized by content.js: { phone: "...", message: "..." }
        let phone = String(item.phone || '').replace(/\D/g, '');
        let message = item.message || '';

        // Heuristic Fix for Egyptian Numbers (01xxxxxxxxx -> 201xxxxxxxxx)
        if (phone.startsWith('01') && phone.length === 11) {
            phone = '2' + phone;
        }

        if (phone.length < 5) { // Basic check
            failCount++;
            window.postMessage({ type: 'UPDATE_STATUS', payload: { current: i + 1, total: dataArray.length, status: `Row ${i + 1}: Invalid Phone` } }, '*');
            continue;
        }

        // Add suffix if missing
        if (!phone.includes('@c.us')) {
            phone = `${phone}@c.us`;
        }

        try {
            if (globalAttachment) {
                // Send file with caption
                await WPP.chat.sendFileMessage(phone, globalAttachment.data, {
                    type: 'auto',
                    caption: message, // Message becomes the caption
                    filename: globalAttachment.name,
                    mimetype: globalAttachment.mimetype
                });
            } else {
                // Send text only
                await WPP.chat.sendTextMessage(phone, message);
            }

            successCount++;
            window.postMessage({ type: 'UPDATE_STATUS', payload: { current: i + 1, total: dataArray.length, status: `Sent to ${item.phone}` } }, '*');

        } catch (err) {
            console.error(err);
            failCount++;
            window.postMessage({ type: 'UPDATE_STATUS', payload: { current: i + 1, total: dataArray.length, status: `Failed: ${item.phone}` } }, '*');
        }

        // Random Delay (5-10 seconds, no consecutive repeats)
        let delaySeconds;
        do {
            delaySeconds = Math.floor(Math.random() * (10 - 5 + 1)) + 5;
        } while (delaySeconds === lastDelaySeconds);

        lastDelaySeconds = delaySeconds;
        const delay = delaySeconds * 1000;

        window.postMessage({ type: 'UPDATE_STATUS', payload: { current: i + 1, total: dataArray.length, status: `Waiting ${delaySeconds}s...` } }, '*');
        await new Promise(r => setTimeout(r, delay));
    }

    window.postMessage({ type: 'DONE_SENDING', payload: { success: successCount, fail: failCount } }, '*');
}
