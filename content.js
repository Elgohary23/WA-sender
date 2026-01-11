// content.js
console.log("WA Bulk Sender: Content Script Loaded");

// Inject Scripts
function injectScripts() {
    const scripts = ['wapi.js', 'injected.js'];
    scripts.forEach(file => {
        const s = document.createElement('script');
        s.src = chrome.runtime.getURL(file);
        s.onload = () => s.remove();
        (document.head || document.documentElement).appendChild(s);
    });
}
injectScripts();

// UI State
let currentMode = 'manual'; // 'manual' | 'excel'
let excelData = [];
let parsedExcel = []; // {phone, message}[]

function createUI() {
    if (document.getElementById('wa-sender-root')) return;

    const root = document.createElement('div');
    root.id = 'wa-sender-root';
    root.innerHTML = `
    <div class="wa-sender-header" id="wa-sender-header">
      <h1>Sender</h1>
      <button class="wa-sender-close" id="wa-sender-close">×</button>
    </div>
    
    <div class="wa-tabs">
        <button class="wa-tab-btn active" data-tab="manual">Manual</button>
        <button class="wa-tab-btn" data-tab="excel">Excel Upload</button>
    </div>

    <div class="wa-sender-body">
         <!-- Manual Tab -->
         <div id="tab-manual" class="tab-content active">
            <div class="form-group">
                <label class="form-label">Phone Numbers (One per line)</label>
                <textarea id="manualNumbers" class="form-textarea" placeholder="201xxxxxxxxx\n966xxxxxxxxx"></textarea>
            </div>
            <div class="form-group">
                <label class="form-label">Message</label>
                <textarea id="manualMessage" class="form-textarea" placeholder="Enter your message here..."></textarea>
            </div>
         </div>

         <!-- Excel Tab -->
         <div id="tab-excel" class="tab-content">
            <div id="dropZone" class="upload-zone">
                <div class="upload-text"><strong>Click to Upload Excel/CSV</strong></div>
                <input type="file" id="fileInput" hidden accept=".xlsx, .xls, .csv" />
            </div>

            <!-- Column Selectors (Hidden initially) -->
            <div id="columnSelectors" class="form-group" style="display:none;">
                <label class="form-label">Map Columns</label>
                <div style="display:flex; gap:10px;">
                    <select id="colPhone" class="form-select" style="flex:1;">
                        <option value="">Select Phone Col</option>
                    </select>
                    <select id="colMsg" class="form-select" style="flex:1;">
                        <option value="">Select Message Col</option>
                    </select>
                </div>
            </div>

            <div class="preview-section">
                <div class="preview-header">
                    <span>Preview (<span id="rowCount">0</span>)</span>
                </div>
                <div class="data-table-wrapper">
                     <table class="data-table" id="dataTable"><thead></thead><tbody></tbody></table>
                </div>
            </div>
         </div>

         <div class="form-group" style="padding: 10px; border-top: 1px solid #eee;">
            <label class="form-label">Attachment (Optional - PDF, Image)</label>
            <input type="file" id="attachmentInput" accept="image/*,.pdf,.doc,.docx" />
         </div>

         <div class="action-bar">
            <button id="sendBtn" class="btn">🚀 Start Sending</button>
            <div id="statusMsg" class="success-message"></div>
         </div>
    </div>
    `;

    document.body.appendChild(root);
    setupEvents(root);
}

function setupEvents(root) {
    // 1. Dragging
    const header = root.querySelector('#wa-sender-header');
    let isDragging = false, startX, startY, initialLeft, initialTop;
    header.addEventListener('mousedown', (e) => {
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const rect = root.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        root.style.left = `${initialLeft + dx}px`;
        root.style.top = `${initialTop + dy}px`;
        root.style.right = 'auto'; root.style.bottom = 'auto'; // Reset
    });
    document.addEventListener('mouseup', () => { isDragging = false; document.body.style.userSelect = ''; });

    // 2. Tabs
    const tabs = root.querySelectorAll('.wa-tab-btn');
    const contents = root.querySelectorAll('.tab-content');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.remove('active'));
            tab.classList.add('active');
            root.querySelector(`#tab-${tab.dataset.tab}`).classList.add('active');
            currentMode = tab.dataset.tab;
        });
    });

    // 3. Close
    root.querySelector('#wa-sender-close').addEventListener('click', () => root.remove());

    // 4. Manual Logic
    // (Handled at Send time)

    // 5. Excel Logic
    const dropZone = root.querySelector('#dropZone');
    const fileInput = root.querySelector('#fileInput');
    const colSelectors = root.querySelector('#columnSelectors');
    const colPhone = root.querySelector('#colPhone');
    const colMsg = root.querySelector('#colMsg');

    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) parseFile(e.target.files[0]);
    });

    // Re-render Preview when columns change
    colPhone.addEventListener('change', updateExcelPreview);
    colMsg.addEventListener('change', updateExcelPreview);

    function parseFile(file) {
        const reader = new FileReader();
        const isCsv = file.name.endsWith('.csv');
        reader.onload = (e) => {
            const data = isCsv ? e.target.result : new Uint8Array(e.target.result);
            const type = isCsv ? 'string' : 'array';
            try {
                const workbook = XLSX.read(data, { type: type });
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                // Get raw data with headers
                const json = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                if (json.length < 2) { alert("Empty file"); return; }

                excelData = json; // Save raw data
                populateColumnSelectors(json[0]); // First row is header
                colSelectors.style.display = 'block';
                dropZone.style.display = 'none'; // Hide upload to save space
            } catch (err) {
                console.error(err);
                alert("Error parsing file");
            }
        };
        if (isCsv) reader.readAsText(file, 'UTF-8');
        else reader.readAsArrayBuffer(file);
    }

    function populateColumnSelectors(headers) {
        colPhone.innerHTML = '<option value="">Select Phone Column</option>';
        colMsg.innerHTML = '<option value="">Select Message Column (Optional)</option>';

        headers.forEach((h, index) => {
            const opt1 = document.createElement('option');
            opt1.value = index; opt1.textContent = h || `Column ${index}`;
            colPhone.appendChild(opt1);

            const opt2 = document.createElement('option');
            opt2.value = index; opt2.textContent = h || `Column ${index}`;
            colMsg.appendChild(opt2);
        });

        // Auto-select if matches common names
        const phoneIdx = headers.findIndex(h => /phone|mobile|tel|number|هاتف|جوال/i.test(h));
        if (phoneIdx > -1) colPhone.value = phoneIdx;

        const msgIdx = headers.findIndex(h => /msg|message|text|رسالة/i.test(h));
        if (msgIdx > -1) colMsg.value = msgIdx;

        updateExcelPreview();
    }

    function updateExcelPreview() {
        if (!excelData.length) return;
        const phoneIdx = parseInt(colPhone.value);
        const msgIdx = parseInt(colMsg.value);

        // Map data based on selection
        parsedExcel = [];
        const previewRows = [];

        // Skip header
        for (let i = 1; i < excelData.length; i++) {
            const row = excelData[i];
            const p = !isNaN(phoneIdx) ? row[phoneIdx] : '';
            const m = !isNaN(msgIdx) ? row[msgIdx] : '';
            if (p) {
                parsedExcel.push({ phone: p, message: m });
                if (previewRows.length < 20) previewRows.push({ phone: p, message: m });
            }
        }

        // Render Table
        const tbody = root.querySelector('#dataTable tbody');
        const thead = root.querySelector('#dataTable thead');
        thead.innerHTML = '<tr><th>Phone</th><th>Message</th></tr>';
        tbody.innerHTML = '';
        previewRows.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${item.phone}</td><td>${item.message || '(Empty)'}</td>`;
            tbody.appendChild(tr);
        });
        root.querySelector('#rowCount').textContent = parsedExcel.length;
    }

    // 6. Send Logic
    const sendBtn = root.querySelector('#sendBtn');
    const statusMsg = root.querySelector('#statusMsg');

    sendBtn.addEventListener('click', async () => {
        let payload = [];

        if (currentMode === 'manual') {
            const rawNums = root.querySelector('#manualNumbers').value;
            const msg = root.querySelector('#manualMessage').value;
            if (!rawNums) { alert("Please enter numbers"); return; }

            payload = rawNums.split('\n')
                .map(n => n.trim())
                .filter(n => n)
                .map(n => ({ phone: n, message: msg }));
        } else {
            if (!parsedExcel.length) { alert("No valid data loaded"); return; }
            payload = parsedExcel;
        }

        if (!payload.length) { alert("Nothing to send"); return; }

        // Handle Attachment
        const attachInput = root.querySelector('#attachmentInput');
        let attachmentData = null;

        if (attachInput.files.length > 0) {
            const file = attachInput.files[0];
            try {
                const base64 = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });
                attachmentData = {
                    name: file.name,
                    mimetype: file.type,
                    data: base64
                };
            } catch (err) {
                alert("Failed to read attachment");
                console.error(err);
                return;
            }
        }

        sendBtn.disabled = true;
        sendBtn.innerHTML = "Processing...";
        statusMsg.textContent = "Initializing...";

        window.postMessage({ type: 'START_SENDING', payload: payload, attachment: attachmentData }, '*');
    });

    // 7. Listeners
    window.addEventListener('message', (e) => {
        if (e.source !== window) return;
        const { type, payload } = e.data;
        if (type === 'UPDATE_STATUS') {
            statusMsg.textContent = payload.status;
            statusMsg.classList.remove('danger-text', 'success-text'); // reset
            if (payload.status.includes('Failed')) statusMsg.classList.add('danger-text');
            else statusMsg.classList.add('success-text');

            if (payload.current) sendBtn.innerHTML = `Sent ${payload.current}/${payload.total}`;
        }
        if (type === 'DONE_SENDING') {
            sendBtn.innerHTML = "✅ Done";
            statusMsg.textContent = `Completed: ${payload.success} Success, ${payload.fail} Failed`;
            setTimeout(() => { sendBtn.disabled = false; sendBtn.innerHTML = "🚀 Start Sending"; }, 3000);
        }
    });
}

// Listen for background click to toggle
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'TOGGLE_UI') {
        const existing = document.getElementById('wa-sender-root');
        if (existing) {
            existing.style.display = existing.style.display === 'none' ? 'flex' : 'none';
        } else {
            createUI();
        }
    }
});

// Init
// Only auto-create if we want it to auto-open, otherwise wait for click.
// User said "I click extension and it doesn't open", implying they expect click-to-open.
// But we also want it available. Let's create it hidden or just create it visible?
// Let's rely on the click for visibility toggling if it's annoying, 
// but for now, let's keep auto-create BUT ensure click helps if it's closed.
if (document.readyState === 'complete') createUI();
else window.addEventListener('load', createUI);

