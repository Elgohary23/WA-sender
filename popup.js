// Popup Logic
document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const previewSection = document.getElementById('previewSection');
    const dataTable = document.getElementById('dataTable');
    const sendBtn = document.getElementById('sendBtn');
    const rowCount = document.getElementById('rowCount');
    const statusMsg = document.getElementById('statusMsg');

    // Trigger file input when clicking drop zone
    dropZone.addEventListener('click', () => fileInput.click());

    // Drag & Drop effects
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length) handleFile(files[0]);
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) handleFile(e.target.files[0]);
    });

    function handleFile(file) {
        statusMsg.textContent = "Reading file...";
        const reader = new FileReader();

        // Handle CSV specifically for encoding (Arabic)
        if (file.name.endsWith('.csv')) {
            reader.onload = (e) => {
                try {
                    const csvText = e.target.result;
                    const workbook = XLSX.read(csvText, { type: 'string' });
                    processWorkbook(workbook);
                } catch (err) {
                    console.error(err);
                    statusMsg.textContent = "Error parsing CSV.";
                }
            };
            reader.readAsText(file, 'UTF-8'); // Force UTF-8
        } else {
            // Handle Excel (.xlsx, .xls)
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    processWorkbook(workbook);
                } catch (err) {
                    console.error(err);
                    statusMsg.textContent = "Error parsing Excel.";
                }
            };
            reader.readAsArrayBuffer(file);
        }
    }

    function processWorkbook(workbook) {
        // Get first sheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert to JSON
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (jsonData.length === 0) {
            statusMsg.textContent = "File is empty!";
            return;
        }

        renderTable(jsonData);
        statusMsg.textContent = "";
        dropZone.style.display = 'none';
        previewSection.style.display = 'block';
        sendBtn.disabled = false;
    }

    function renderTable(data) {
        const thead = dataTable.querySelector('thead');
        const tbody = dataTable.querySelector('tbody');
        thead.innerHTML = '';
        tbody.innerHTML = '';

        // Headers (first row)
        const headers = data[0];
        const trHead = document.createElement('tr');
        headers.forEach(text => {
            const th = document.createElement('th');
            th.textContent = text || "Col";
            trHead.appendChild(th);
        });
        thead.appendChild(trHead);

        // Body (limit to 50 rows for preview)
        const rows = data.slice(1, 50);
        rows.forEach(rowData => {
            const tr = document.createElement('tr');
            rowData.forEach(cellData => {
                const td = document.createElement('td');
                td.textContent = cellData;
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });

        rowCount.textContent = `${data.length - 1} contacts`; // Minus header
    }

    sendBtn.addEventListener('click', () => {
        sendBtn.disabled = true;
        sendBtn.innerHTML = "⏳ Sending...";

        // Simulation of sending
        let count = 0;
        const total = parseInt(rowCount.textContent);

        const interval = setInterval(() => {
            count++;
            statusMsg.textContent = `Sent ${count} / ${total}`;
            if (count >= total || count >= 10) { // Limit sim
                clearInterval(interval);
                sendBtn.innerHTML = "✅ Done";
                statusMsg.textContent = "All messages sent (Simulation)";
                setTimeout(() => {
                    sendBtn.disabled = false;
                    sendBtn.innerHTML = "🚀 Start Sending";
                }, 2000);
            }
        }, 500);
    });
});
