// 資料儲存（使用 localStorage）
let tenants = JSON.parse(localStorage.getItem('tenants') || '[]');
let owners = JSON.parse(localStorage.getItem('owners') || '[]');
let rents = JSON.parse(localStorage.getItem('rents') || '[]');

// 用戶資料（預設帳號 admin / 12345）
const DEFAULT_USERS = [
    { username: 'admin', password: '12345' }
];

function getStoredUsers() {
    try {
        const u = localStorage.getItem('rentUsers');
        return u ? JSON.parse(u) : DEFAULT_USERS;
    } catch (e) {
        return DEFAULT_USERS;
    }
}

function saveStoredUsers(users) {
    localStorage.setItem('rentUsers', JSON.stringify(users));
}

// ========== 備份與還原 ==========
function exportData() {
    const backup = {
        version: 1,
        exportDate: new Date().toISOString(),
        tenants: tenants,
        owners: owners,
        rents: rents,
        users: getStoredUsers()
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '租賃系統備份_' + toLocalDateString(new Date()) + '.json';
    a.click();
    URL.revokeObjectURL(url);
}

function importData(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const backup = JSON.parse(e.target.result);
            if (!backup.tenants || !Array.isArray(backup.tenants)) {
                alert('備份檔格式不正確（缺少租客資料）');
                event.target.value = '';
                return;
            }
            if (!confirm('還原將會覆蓋目前的租客、房東、月租及用戶資料，確定要還原嗎？')) {
                event.target.value = '';
                return;
            }
            
            tenants = Array.isArray(backup.tenants) ? backup.tenants : [];
            owners = Array.isArray(backup.owners) ? backup.owners : [];
            rents = Array.isArray(backup.rents) ? backup.rents : [];
            
            localStorage.setItem('tenants', JSON.stringify(tenants));
            localStorage.setItem('owners', JSON.stringify(owners));
            localStorage.setItem('rents', JSON.stringify(rents));
            
            if (backup.users && Array.isArray(backup.users) && backup.users.length > 0) {
                saveStoredUsers(backup.users);
            }
            
            loadTenants();
            loadOwners();
            loadRents();
            populateRentFilters();
            loadUsers();
            alert('還原完成！');
        } catch (err) {
            alert('無法讀取備份檔，請確認是系統匯出的 JSON 檔案。');
        }
        event.target.value = '';
    };
    reader.readAsText(file, 'UTF-8');
}

function isLoggedIn() {
    return !!sessionStorage.getItem('rentLoggedUser');
}

/** 僅管理員可見「系統維護」「雲端」分頁，避免一般使用者誤按 */
function updateMaintainTabVisibility() {
    const isAdmin = getLoggedUser() === 'admin';
    const maintainTab = document.getElementById('tabSystemMaintain');
    const cloudTab = document.getElementById('tabCloud');
    if (maintainTab) maintainTab.style.display = isAdmin ? '' : 'none';
    if (cloudTab) cloudTab.style.display = isAdmin ? '' : 'none';
}

function setLoggedUser(username) {
    sessionStorage.setItem('rentLoggedUser', username);
}

function getLoggedUser() {
    return sessionStorage.getItem('rentLoggedUser');
}

function doLogin(event) {
    event.preventDefault();
    const username = (document.getElementById('loginUsername').value || '').trim();
    const password = (document.getElementById('loginPassword').value || '');
    const errEl = document.getElementById('loginError');
    const users = getStoredUsers();
    const found = users.find(u => u.username === username && u.password === password);
    if (!found) {
        errEl.textContent = '用戶名稱或密碼錯誤，無法登入。';
        return;
    }
    errEl.textContent = '';
    setLoggedUser(username);
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    document.getElementById('currentUserName').textContent = username;
    updateMaintainTabVisibility();
    initTabs();
    loadTenants();
    loadOwners();
    loadRents();
    populateRentFilters();
    if (document.getElementById('usersTableBody')) {
        loadUsers();
    }
}

function logout() {
    sessionStorage.removeItem('rentLoggedUser');
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('loginUsername').value = '';
    document.getElementById('loginPassword').value = '';
    document.getElementById('loginError').textContent = '';
}

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    if (isLoggedIn()) {
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';
        document.getElementById('currentUserName').textContent = getLoggedUser();
        updateMaintainTabVisibility();
        initTabs();
        loadTenants();
        loadOwners();
        loadRents();
        populateRentFilters();
        loadUsers();
    } else {
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('mainApp').style.display = 'none';
    }
});

// 標籤頁切換
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            // 移除所有活動狀態
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            // 添加活動狀態
            btn.classList.add('active');
            document.getElementById(targetTab).classList.add('active');
        });
    });
}

// ========== 租客管理 ==========
function formatContractPeriod(tenant) {
    const start = tenant.contractStart ? formatDateForReceipt(new Date(tenant.contractStart)) : '-';
    const end = tenant.contractEnd ? formatDateForReceipt(new Date(tenant.contractEnd)) : '-';
    return start + ' 至 ' + end;
}

function loadTenants() {
    const tbody = document.getElementById('tenantsTableBody');
    tbody.innerHTML = '';
    
    tenants.forEach(tenant => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${tenant.name}</td>
            <td>${tenant.phone}</td>
            <td>${tenant.address}</td>
            <td>${formatContractPeriod(tenant)}</td>
            <td>
                <button class="btn btn-edit" onclick="editTenant('${tenant.id}')">編輯</button>
                <button class="btn btn-danger" onclick="deleteTenant('${tenant.id}')">刪除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function openTenantModal(id = null) {
    const modal = document.getElementById('tenantModal');
    const form = document.getElementById('tenantForm');
    
    if (id) {
        const tenant = tenants.find(t => t.id === id);
        if (tenant) {
            document.getElementById('tenantId').value = tenant.id;
            document.getElementById('tenantName').value = tenant.name;
            document.getElementById('tenantPhone').value = tenant.phone;
            document.getElementById('tenantIdCard').value = tenant.idCard || '';
            document.getElementById('tenantAddress').value = tenant.address;
            document.getElementById('tenantContractStart').value = tenant.contractStart || '';
            document.getElementById('tenantContractEnd').value = tenant.contractEnd || '';
            document.getElementById('tenantMoveInDate').value = tenant.moveInDate || '';
            document.getElementById('tenantWechat').value = tenant.wechat || '';
            document.getElementById('tenantWhatsapp').value = tenant.whatsapp || '';
            document.getElementById('tenantRemarks').value = tenant.remarks || '';
            document.getElementById('tenantPaymentMethod').value = tenant.paymentMethod || '';
            document.getElementById('tenantDeposit').value = tenant.deposit != null ? tenant.deposit : '';
            document.getElementById('tenantMonthlyRent').value = tenant.monthlyRent != null ? tenant.monthlyRent : '';
            document.getElementById('tenantOwnerId').value = tenant.ownerId || '';
            
            // 載入文件資訊
            if (tenant.leaseFile) {
                document.getElementById('tenantLease').value = tenant.leaseFile;
                document.getElementById('tenantLeaseFileName').textContent = '已上傳: ' + (tenant.leaseFileName || '租約文件.pdf');
                document.getElementById('tenantLeaseFileName').classList.add('show');
            }
            if (tenant.stampDutyFile) {
                document.getElementById('tenantStampDuty').value = tenant.stampDutyFile;
                document.getElementById('tenantStampDutyFileName').textContent = '已上傳: ' + (tenant.stampDutyFileName || '印花稅文件.pdf');
                document.getElementById('tenantStampDutyFileName').classList.add('show');
            }
            if (tenant.proofFile) {
                document.getElementById('tenantProof').value = tenant.proofFile;
                document.getElementById('tenantProofFileName').textContent = '已上傳: ' + (tenant.proofFileName || '證明文件.pdf');
                document.getElementById('tenantProofFileName').classList.add('show');
            }
        }
    } else {
        form.reset();
        document.getElementById('tenantId').value = '';
        document.getElementById('tenantLeaseFileName').classList.remove('show');
        document.getElementById('tenantStampDutyFileName').classList.remove('show');
        document.getElementById('tenantProofFileName').classList.remove('show');
    }
    
    // 更新房東選單
    updateOwnerSelectForTenant();
    
    modal.classList.add('active');
}

function updateOwnerSelectForTenant() {
    const ownerSelect = document.getElementById('tenantOwnerId');
    if (!ownerSelect) return;
    
    ownerSelect.innerHTML = '<option value="">請選擇房東（用於自動生成月租）</option>';
    owners.forEach(owner => {
        const option = document.createElement('option');
        option.value = owner.id;
        option.textContent = owner.name;
        ownerSelect.appendChild(option);
    });
}

function closeTenantModal() {
    document.getElementById('tenantModal').classList.remove('active');
}

function saveTenant(event) {
    event.preventDefault();
    
    const id = document.getElementById('tenantId').value;
    const tenantData = {
        name: document.getElementById('tenantName').value,
        phone: document.getElementById('tenantPhone').value,
        idCard: document.getElementById('tenantIdCard').value,
        address: document.getElementById('tenantAddress').value,
        contractStart: document.getElementById('tenantContractStart').value,
        contractEnd: document.getElementById('tenantContractEnd').value,
        moveInDate: document.getElementById('tenantMoveInDate').value,
        wechat: document.getElementById('tenantWechat').value,
        whatsapp: document.getElementById('tenantWhatsapp').value,
        remarks: document.getElementById('tenantRemarks').value,
        paymentMethod: document.getElementById('tenantPaymentMethod').value,
        deposit: document.getElementById('tenantDeposit').value ? parseFloat(document.getElementById('tenantDeposit').value) : null,
        monthlyRent: document.getElementById('tenantMonthlyRent').value ? parseFloat(document.getElementById('tenantMonthlyRent').value) : null,
        ownerId: document.getElementById('tenantOwnerId').value || null
    };
    
    // 處理文件上傳
    const leaseFile = document.getElementById('tenantLease').value;
    const stampDutyFile = document.getElementById('tenantStampDuty').value;
    const proofFile = document.getElementById('tenantProof').value;
    
    if (leaseFile) {
        tenantData.leaseFile = leaseFile;
        tenantData.leaseFileName = document.getElementById('tenantLeaseFile').files[0]?.name || '租約文件.pdf';
    }
    if (stampDutyFile) {
        tenantData.stampDutyFile = stampDutyFile;
        tenantData.stampDutyFileName = document.getElementById('tenantStampDutyFile').files[0]?.name || '印花稅文件.pdf';
    }
    if (proofFile) {
        tenantData.proofFile = proofFile;
        tenantData.proofFileName = document.getElementById('tenantProofFile').files[0]?.name || '證明文件.pdf';
    }
    
    if (id) {
        // 更新
        const index = tenants.findIndex(t => t.id === id);
        if (index !== -1) {
            // 保留現有文件（如果沒有上傳新文件）
            if (!leaseFile && tenants[index].leaseFile) {
                tenantData.leaseFile = tenants[index].leaseFile;
                tenantData.leaseFileName = tenants[index].leaseFileName;
            }
            if (!stampDutyFile && tenants[index].stampDutyFile) {
                tenantData.stampDutyFile = tenants[index].stampDutyFile;
                tenantData.stampDutyFileName = tenants[index].stampDutyFileName;
            }
            if (!proofFile && tenants[index].proofFile) {
                tenantData.proofFile = tenants[index].proofFile;
                tenantData.proofFileName = tenants[index].proofFileName;
            }
            tenants[index] = { ...tenants[index], ...tenantData };
        }
    } else {
        // 新增
        tenantData.id = generateId();
        tenants.push(tenantData);
    }
    
    localStorage.setItem('tenants', JSON.stringify(tenants));
    loadTenants();
    closeTenantModal();
    updateRentSelects();
}

// 處理文件上傳
function handleFileUpload(fileInputId, hiddenInputId) {
    const fileInput = document.getElementById(fileInputId);
    const hiddenInput = document.getElementById(hiddenInputId);
    const fileNameDiv = document.getElementById(fileInputId + 'Name');
    
    if (fileInput.files && fileInput.files[0]) {
        const file = fileInput.files[0];
        
        if (file.type !== 'application/pdf') {
            alert('請上傳 PDF 格式的文件！');
            fileInput.value = '';
            return;
        }
        
        // 將文件轉換為 base64 字串儲存
        const reader = new FileReader();
        reader.onload = function(e) {
            hiddenInput.value = e.target.result;
            fileNameDiv.textContent = '已選擇: ' + file.name;
            fileNameDiv.classList.add('show');
        };
        reader.readAsDataURL(file);
    }
}

function editTenant(id) {
    openTenantModal(id);
}

function deleteTenant(id) {
    if (confirm('確定要刪除此租客嗎？')) {
        tenants = tenants.filter(t => t.id !== id);
        // 同時刪除相關的月租記錄
        rents = rents.filter(r => r.tenantId !== id);
        localStorage.setItem('tenants', JSON.stringify(tenants));
        localStorage.setItem('rents', JSON.stringify(rents));
        loadTenants();
        loadRents();
    }
}

// ========== 房東管理 ==========
function loadOwners() {
    const tbody = document.getElementById('ownersTableBody');
    tbody.innerHTML = '';
    
    owners.forEach(owner => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${owner.name}</td>
            <td>${owner.phone}</td>
            <td>${owner.idCard}</td>
            <td>${owner.bankAccount || '-'}</td>
            <td>
                <button class="btn btn-edit" onclick="editOwner('${owner.id}')">編輯</button>
                <button class="btn btn-danger" onclick="deleteOwner('${owner.id}')">刪除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function openOwnerModal(id = null) {
    const modal = document.getElementById('ownerModal');
    const form = document.getElementById('ownerForm');
    
    if (id) {
        const owner = owners.find(o => o.id === id);
        if (owner) {
            document.getElementById('ownerId').value = owner.id;
            document.getElementById('ownerName').value = owner.name;
            document.getElementById('ownerPhone').value = owner.phone;
            document.getElementById('ownerIdCard').value = owner.idCard;
            document.getElementById('ownerBankAccount').value = owner.bankAccount || '';
        }
    } else {
        form.reset();
        document.getElementById('ownerId').value = '';
    }
    
    modal.classList.add('active');
}

function closeOwnerModal() {
    document.getElementById('ownerModal').classList.remove('active');
}

function saveOwner(event) {
    event.preventDefault();
    
    const id = document.getElementById('ownerId').value;
    const ownerData = {
        name: document.getElementById('ownerName').value,
        phone: document.getElementById('ownerPhone').value,
        idCard: document.getElementById('ownerIdCard').value,
        bankAccount: document.getElementById('ownerBankAccount').value
    };
    
    if (id) {
        // 更新
        const index = owners.findIndex(o => o.id === id);
        if (index !== -1) {
            owners[index] = { ...owners[index], ...ownerData };
        }
    } else {
        // 新增
        ownerData.id = generateId();
        owners.push(ownerData);
    }
    
    localStorage.setItem('owners', JSON.stringify(owners));
    loadOwners();
    closeOwnerModal();
    updateRentSelects();
}

function editOwner(id) {
    openOwnerModal(id);
}

function deleteOwner(id) {
    if (confirm('確定要刪除此房東嗎？')) {
        owners = owners.filter(o => o.id !== id);
        // 同時刪除相關的月租記錄
        rents = rents.filter(r => r.ownerId !== id);
        localStorage.setItem('owners', JSON.stringify(owners));
        localStorage.setItem('rents', JSON.stringify(rents));
        loadOwners();
        loadRents();
    }
}

// ========== 月租管理 ==========
function loadRents() {
    const tbody = document.getElementById('rentsTableBody');
    tbody.innerHTML = '';
    
    // 新增的租單排在最前（依加入順序反序）
    const sortedRents = rents.slice().reverse();
    
    sortedRents.forEach(rent => {
        const tenant = tenants.find(t => t.id === rent.tenantId);
        const owner = owners.find(o => o.id === rent.ownerId);
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${formatReceiptNo(rent.receiptNo)}</td>
            <td>${tenant ? tenant.name : '-'}</td>
            <td>${tenant ? tenant.address : '-'}</td>
            <td>$${rent.amount.toLocaleString()}</td>
            <td>${getRentPeriodDisplay(rent.id)}</td>
            <td><span class="status-badge status-${getStatusClass(rent.status)}">${rent.status}</span></td>
            <td>
                <button class="btn btn-edit" onclick="editRent('${rent.id}')">編輯</button>
                <button class="btn btn-print" onclick="openReceiptModal('${rent.id}')">列印收據</button>
                <button class="btn btn-danger" onclick="deleteRent('${rent.id}')">刪除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function filterRents() {
    const monthFilter = document.getElementById('monthFilter').value;
    const yearFilter = document.getElementById('yearFilter').value;
    
    let filteredRents = rents;
    
    if (yearFilter) {
        filteredRents = filteredRents.filter(r => r.month.startsWith(yearFilter));
    }
    
    if (monthFilter) {
        const fullMonth = yearFilter ? `${yearFilter}-${monthFilter}` : null;
        if (fullMonth) {
            filteredRents = filteredRents.filter(r => r.month.startsWith(fullMonth));
        }
    }
    
    const tbody = document.getElementById('rentsTableBody');
    tbody.innerHTML = '';
    
    // 篩選結果也依「最新在前」排序（依在原始陣列中的順序反序）
    const sortedFiltered = filteredRents.slice().sort((a, b) => rents.indexOf(b) - rents.indexOf(a));
    
    sortedFiltered.forEach(rent => {
        const tenant = tenants.find(t => t.id === rent.tenantId);
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${formatReceiptNo(rent.receiptNo)}</td>
            <td>${tenant ? tenant.name : '-'}</td>
            <td>${tenant ? tenant.address : '-'}</td>
            <td>$${rent.amount.toLocaleString()}</td>
            <td>${getRentPeriodDisplay(rent.id)}</td>
            <td><span class="status-badge status-${getStatusClass(rent.status)}">${rent.status}</span></td>
            <td>
                <button class="btn btn-edit" onclick="editRent('${rent.id}')">編輯</button>
                <button class="btn btn-print" onclick="openReceiptModal('${rent.id}')">列印收據</button>
                <button class="btn btn-danger" onclick="deleteRent('${rent.id}')">刪除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function populateRentFilters() {
    const monthFilter = document.getElementById('monthFilter');
    const yearFilter = document.getElementById('yearFilter');
    
    monthFilter.innerHTML = '<option value="">全部月份</option>';
    yearFilter.innerHTML = '<option value="">全部年份</option>';
    
    // 取得所有唯一的年份和月份
    const years = [...new Set(rents.map(r => r.month && r.month.split('-')[0]).filter(Boolean))].sort().reverse();
    const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
    
    years.forEach(year => {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = `${year}年`;
        yearFilter.appendChild(option);
    });
    
    months.forEach((month, index) => {
        const option = document.createElement('option');
        option.value = month;
        option.textContent = `${index + 1}月`;
        monthFilter.appendChild(option);
    });
}

function filterRents() {
    const monthFilter = document.getElementById('monthFilter').value;
    const yearFilter = document.getElementById('yearFilter').value;
    
    let filteredRents = rents;
    
    if (yearFilter) {
        filteredRents = filteredRents.filter(r => r.month.startsWith(yearFilter));
    }
    
    if (monthFilter) {
        const fullMonth = yearFilter ? `${yearFilter}-${monthFilter}` : null;
        if (fullMonth) {
            filteredRents = filteredRents.filter(r => r.month.startsWith(fullMonth));
        }
    }
    
    const tbody = document.getElementById('rentsTableBody');
    tbody.innerHTML = '';
    
    filteredRents.forEach(rent => {
        const tenant = tenants.find(t => t.id === rent.tenantId);
        const owner = owners.find(o => o.id === rent.ownerId);
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${tenant ? tenant.name : '-'}</td>
            <td>${tenant ? tenant.address : '-'}</td>
            <td>$${rent.amount.toLocaleString()}</td>
            <td>${getRentPeriodDisplay(rent.id)}</td>
            <td><span class="status-badge status-${getStatusClass(rent.status)}">${rent.status}</span></td>
            <td>
                <button class="btn btn-edit" onclick="editRent('${rent.id}')">編輯</button>
                <button class="btn btn-print" onclick="openReceiptModal('${rent.id}')">列印收據</button>
                <button class="btn btn-danger" onclick="deleteRent('${rent.id}')">刪除</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function openRentModal(id = null) {
    const modal = document.getElementById('rentModal');
    updateRentSelects();
    
    if (id) {
        const rent = rents.find(r => r.id === id);
        if (rent) {
            document.getElementById('rentId').value = rent.id;
            document.getElementById('rentReceiptNo').value = rent.receiptNo ? formatReceiptNo(rent.receiptNo) : '';
            document.getElementById('rentTenantId').value = rent.tenantId;
            document.getElementById('rentAmount').value = rent.amount;
            document.getElementById('rentPaymentMethod').value = rent.paymentMethod || '';
            document.getElementById('rentStatus').value = rent.status;
            
            // 載入租期
            if (rent.periodStart) {
                document.getElementById('rentPeriodStart').value = rent.periodStart;
            }
            if (rent.periodEnd) {
                document.getElementById('rentPeriodEnd').value = rent.periodEnd;
            }
            
            const tenant = tenants.find(t => t.id === rent.tenantId);
            const addressEl = document.getElementById('rentAddressDisplay');
            if (addressEl) addressEl.textContent = tenant ? (tenant.address || '—') : '—';
        }
    } else {
        document.getElementById('rentForm').reset();
        document.getElementById('rentId').value = '';
        document.getElementById('rentReceiptNo').value = '';
        const addressEl = document.getElementById('rentAddressDisplay');
        if (addressEl) addressEl.textContent = '—';
        // 清空租期
        document.getElementById('rentPeriodStart').value = '';
        document.getElementById('rentPeriodEnd').value = '';
    }
    
    modal.classList.add('active');
}

function closeRentModal() {
    document.getElementById('rentModal').classList.remove('active');
}

function updateRentSelects() {
    const tenantSelect = document.getElementById('rentTenantId');
    
    // 更新租客選單
    tenantSelect.innerHTML = '<option value="">請選擇租客</option>';
    tenants.forEach(tenant => {
        const option = document.createElement('option');
        option.value = tenant.id;
        option.textContent = `${tenant.name} - ${tenant.address}`;
        tenantSelect.appendChild(option);
    });
}

// 月租管理：選擇租客時自動帶出地址、租金金額、租期
function onRentTenantChange() {
    const tenantId = document.getElementById('rentTenantId').value;
    const addressEl = document.getElementById('rentAddressDisplay');
    const amountInput = document.getElementById('rentAmount');
    const periodStartInput = document.getElementById('rentPeriodStart');
    const periodEndInput = document.getElementById('rentPeriodEnd');
    
    if (!addressEl) return;
    
    if (!tenantId) {
        addressEl.textContent = '—';
        amountInput.value = '';
        if (periodStartInput) periodStartInput.value = '';
        if (periodEndInput) periodEndInput.value = '';
        return;
    }
    
    const tenant = tenants.find(t => t.id === tenantId);
    if (!tenant) {
        addressEl.textContent = '—';
        return;
    }
    
    // 自動帶出租賃地址
    addressEl.textContent = tenant.address || '—';
    
    // 自動帶出月租金額
    if (tenant.monthlyRent != null && tenant.monthlyRent > 0) {
        amountInput.value = tenant.monthlyRent;
    } else {
        amountInput.value = '';
    }
    
    // 自動計算並填入租期
    if (periodStartInput && periodEndInput) {
        // 查找同一個租客、同地址的最後一筆記錄
        const tenantRents = rents
            .filter(r => r.tenantId === tenantId)
            .map(r => {
                const t = tenants.find(t => t.id === r.tenantId);
                return { ...r, tenantAddress: t ? t.address : '' };
            })
            .filter(r => r.tenantAddress === tenant.address) // 同地址
            .sort((a, b) => {
                // 按租期結束日期排序，如果沒有則按月份排序
                if (a.periodEnd && b.periodEnd) {
                    return new Date(b.periodEnd) - new Date(a.periodEnd);
                } else if (a.periodEnd) {
                    return -1;
                } else if (b.periodEnd) {
                    return 1;
                } else {
                    const dateA = new Date(a.month + '-01');
                    const dateB = new Date(b.month + '-01');
                    return dateB - dateA;
                }
            });
        
        let startDate;
        let endDate;
        
        if (tenantRents.length > 0) {
            // 找到最後一筆記錄的租期結束日期
            const lastRent = tenantRents[0];
            if (lastRent.periodEnd) {
                // 如果有儲存的租期結束日期，開始日期 = 結束日期 + 1
                const lastEndDate = new Date(lastRent.periodEnd);
                startDate = new Date(lastEndDate);
                startDate.setDate(startDate.getDate() + 1);
            } else {
                // 否則使用計算邏輯：上一筆記錄的月份最後一天 + 1
                const lastMonth = lastRent.month;
                const [lastYear, lastMonthNum] = lastMonth.split('-').map(Number);
                const lastDay = new Date(lastYear, lastMonthNum, 0).getDate();
                const lastDate = new Date(lastYear, lastMonthNum - 1, lastDay);
                startDate = new Date(lastDate);
                startDate.setDate(startDate.getDate() + 1);
            }
        } else {
            // 如果沒有上一筆記錄，使用租客的合約開始日期
            if (tenant.contractStart) {
                startDate = new Date(tenant.contractStart);
            } else {
                // 否則使用當前月份第一天
                const today = new Date();
                startDate = new Date(today.getFullYear(), today.getMonth(), 1);
            }
        }
        
        // 計算結束日期：若開始是1號則用當月月底；否則到下一個月同一日然後減一日
        const startDay = startDate.getDate();
        
        if (startDay === 1) {
            // 如果每月1號開始，則至當月月底
            endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
        } else {
            // 如果租期不是1號，則到下一個月同一日然後減一日
            endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate() - 1);
        }
        
        // 填入表單（使用本地日期，避免時區導致少一天）
        periodStartInput.value = toLocalDateString(startDate);
        periodEndInput.value = toLocalDateString(endDate);
    }
}

function saveRent(event) {
    event.preventDefault();
    
    const id = document.getElementById('rentId').value;
    const tenantId = document.getElementById('rentTenantId').value;
    const tenant = tenants.find(t => t.id === tenantId);
    
    let receiptNo = (document.getElementById('rentReceiptNo').value || '').replace(/\D/g, '');
    if (receiptNo.length > 6) receiptNo = receiptNo.slice(0, 6);
    
    if (id) {
        // 編輯：若未填則保留原編號
        const existing = rents.find(r => r.id === id);
        if (!receiptNo && existing && existing.receiptNo) {
            receiptNo = String(existing.receiptNo).replace(/\D/g, '').padStart(6, '0').slice(-6);
        }
    }
    if (!receiptNo) {
        // 新增或無原編號：自動產生 6 位（現有最大 + 1）
        const maxNo = rents.reduce((max, r) => {
            const n = parseInt(String(r.receiptNo || '0').replace(/\D/g, ''), 10) || 0;
            return n > max ? n : max;
        }, 0);
        receiptNo = String(maxNo + 1).padStart(6, '0');
    } else {
        receiptNo = receiptNo.padStart(6, '0');
    }
    
    const periodStart = document.getElementById('rentPeriodStart').value;
    const periodEnd = document.getElementById('rentPeriodEnd').value;
    
    if (periodStart && periodEnd && new Date(periodStart) >= new Date(periodEnd)) {
        alert('租期開始日期必須早於結束日期！');
        return;
    }
    
    const rentData = {
        tenantId: tenantId,
        ownerId: tenant ? (tenant.ownerId || null) : null,
        receiptNo: receiptNo,
        amount: parseFloat(document.getElementById('rentAmount').value),
        month: new Date().toISOString().slice(0, 7),
        paymentMethod: document.getElementById('rentPaymentMethod').value,
        status: document.getElementById('rentStatus').value,
        periodStart: periodStart || null,
        periodEnd: periodEnd || null
    };
    
    if (id) {
        // 更新
        const index = rents.findIndex(r => r.id === id);
        if (index !== -1) {
            rents[index] = { ...rents[index], ...rentData };
        }
    } else {
        // 新增
        rentData.id = generateId();
        rents.push(rentData);
    }
    
    localStorage.setItem('rents', JSON.stringify(rents));
    loadRents();
    closeRentModal();
}

function editRent(id) {
    openRentModal(id);
}

function deleteRent(id) {
    if (confirm('確定要刪除此月租記錄嗎？')) {
        rents = rents.filter(r => r.id !== id);
        localStorage.setItem('rents', JSON.stringify(rents));
        loadRents();
    }
}

// ========== 工具函數 ==========
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// 將 Date 轉為 YYYY-MM-DD（依本地時區，避免 toISOString 在 UTC+8 少一天）
function toLocalDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// 將 YYYY-MM-DD 字串轉為本地 Date（避免 new Date(str) 用 UTC 導致少一天）
function parseLocalDate(dateStr) {
    if (!dateStr || !dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-TW');
}

function formatMonth(monthString) {
    if (!monthString) return '-';
    const [year, month] = monthString.split('-');
    return `${year}年${parseInt(month)}月`;
}

// 租單編號顯示為 6 位（不足補 0）
function formatReceiptNo(no) {
    if (no == null || no === '') return '—';
    const s = String(no).replace(/\D/g, '');
    if (!s) return '—';
    return s.padStart(6, '0').slice(-6);
}

function getStatusClass(status) {
    const statusMap = {
        '已繳': 'paid',
        '未繳': 'unpaid',
        '逾期': 'overdue'
    };
    return statusMap[status] || 'unpaid';
}

// 取得該筆月租的租期顯示（年月日至年月日）
function getRentPeriodDisplay(rentId) {
    const rent = rents.find(r => r.id === rentId);
    if (!rent) return '-';
    
    // 如果記錄中有直接儲存的租期，優先使用（以本地日期解析，顯示為 年月日 至 年月日）
    if (rent.periodStart && rent.periodEnd) {
        const startDate = parseLocalDate(rent.periodStart);
        const endDate = parseLocalDate(rent.periodEnd);
        if (startDate && endDate) {
            const start = formatDateForReceipt(startDate);
            const end = formatDateForReceipt(endDate);
            return start + ' 至 ' + end;
        }
    }
    
    // 否則使用計算的租期（已是 年月日 格式）
    const p = calculateRentPeriod(rentId);
    return p.startDate === '-' && p.endDate === '-' ? '-' : (p.startDate + ' 至 ' + p.endDate);
}

// 表單中自動計算租期
function calculateRentPeriodForForm() {
    const tenantId = document.getElementById('rentTenantId').value;
    if (!tenantId) {
        alert('請先選擇租客！');
        return;
    }
    
    // 查找該租客上一筆已繳費的記錄
    const tenantRents = rents
        .filter(r => r.tenantId === tenantId && r.status === '已繳')
        .sort((a, b) => {
            const dateA = new Date(a.month + '-01');
            const dateB = new Date(b.month + '-01');
            return dateB - dateA; // 降序排列
        });
    
    let startDate;
    let endDate;
    
    if (tenantRents.length > 0) {
        // 找到上一筆記錄的租期結束日期
        const lastRent = tenantRents[0];
        if (lastRent.periodEnd) {
            // 如果有儲存的租期結束日期，開始日期 = 結束日期 + 1
            const lastEndDate = new Date(lastRent.periodEnd);
            startDate = new Date(lastEndDate);
            startDate.setDate(startDate.getDate() + 1);
        } else {
            // 否則使用計算邏輯
            const lastMonth = lastRent.month;
            const [lastYear, lastMonthNum] = lastMonth.split('-').map(Number);
            const lastDay = new Date(lastYear, lastMonthNum, 0).getDate();
            const lastDate = new Date(lastYear, lastMonthNum - 1, lastDay);
            startDate = new Date(lastDate);
            startDate.setDate(startDate.getDate() + 1);
        }
    } else {
        // 如果沒有上一筆記錄，使用租客的合約開始日期
        const tenant = tenants.find(t => t.id === tenantId);
        if (tenant && tenant.contractStart) {
            startDate = new Date(tenant.contractStart);
        } else {
            // 否則使用當前月份第一天
            const today = new Date();
            startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        }
    }
    
    // 計算結束日期：若開始是1號則用當月月底；否則到下一個月同一日然後減一日
    const startDay = startDate.getDate();
    
    if (startDay === 1) {
        // 如果每月1號開始，則至當月月底
        endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
    } else {
        // 如果租期不是1號，則到下一個月同一日然後減一日
        endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate() - 1);
    }
    
    // 填入表單（使用本地日期，避免時區導致少一天）
    document.getElementById('rentPeriodStart').value = toLocalDateString(startDate);
    document.getElementById('rentPeriodEnd').value = toLocalDateString(endDate);
}

// ========== 租單收據功能 ==========
let currentReceiptRentId = null;

function openReceiptModal(rentId) {
    currentReceiptRentId = rentId;
    const rent = rents.find(r => r.id === rentId);
    if (!rent) return;
    
    const tenant = tenants.find(t => t.id === rent.tenantId);
    const owner = owners.find(o => o.id === rent.ownerId);
    
    if (!tenant || !owner) {
        alert('找不到相關的租客或房東資訊！');
        return;
    }
    
    // 取得租期（優先使用儲存的租期，以年月日表示）
    let period;
    if (rent.periodStart && rent.periodEnd) {
        const startD = parseLocalDate(rent.periodStart);
        const endD = parseLocalDate(rent.periodEnd);
        period = (startD && endD) ? {
            startDate: formatDateForReceipt(startD),
            endDate: formatDateForReceipt(endD)
        } : calculateRentPeriod(rentId);
    } else {
        period = calculateRentPeriod(rentId);
    }
    
    // 設定收據日期為今天
    const today = toLocalDateString(new Date());
    document.getElementById('receiptDate').value = today;
    
    // 當收據日期改變時更新顯示
    document.getElementById('receiptDate').addEventListener('change', function() {
        const selectedDate = this.value;
        if (selectedDate) {
            const formattedDate = formatDateForReceipt(new Date(selectedDate));
            const dateDisplay = document.getElementById('receiptDateDisplay');
            if (dateDisplay) {
                dateDisplay.textContent = formattedDate;
            }
        }
    });
    
    // 生成收據內容
    const receiptContent = document.getElementById('receiptContent');
    const receiptDateDisplay = formatDateForReceipt(new Date(today));
    receiptContent.innerHTML = `
        <div class="receipt-header">
            <h3>租單收據</h3>
        </div>
        <div class="receipt-info">
            <div class="receipt-info-row">
                <span class="receipt-info-label">收據日期：</span>
                <span class="receipt-info-value" id="receiptDateDisplay">${receiptDateDisplay}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">租單編號：</span>
                <span class="receipt-info-value">${formatReceiptNo(rent.receiptNo)}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">租客姓名：</span>
                <span class="receipt-info-value">${tenant.name}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">租客電話：</span>
                <span class="receipt-info-value">${tenant.phone}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">租賃地址：</span>
                <span class="receipt-info-value">${tenant.address}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">房東姓名：</span>
                <span class="receipt-info-value">${owner.name}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">房東電話：</span>
                <span class="receipt-info-value">${owner.phone}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">租期：</span>
                <span class="receipt-info-value">${period.startDate} 至 ${period.endDate}</span>
            </div>
            <div class="receipt-info-row">
                <span class="receipt-info-label">繳費月份：</span>
                <span class="receipt-info-value">${formatMonth(rent.month)}</span>
            </div>
            ${tenant.wechat ? `<div class="receipt-info-row"><span class="receipt-info-label">WeChat：</span><span class="receipt-info-value">${tenant.wechat}</span></div>` : ''}
            ${tenant.whatsapp ? `<div class="receipt-info-row"><span class="receipt-info-label">WhatsApp：</span><span class="receipt-info-value">${tenant.whatsapp}</span></div>` : ''}
            ${(rent.paymentMethod || tenant.paymentMethod) ? `<div class="receipt-info-row"><span class="receipt-info-label">付款方式：</span><span class="receipt-info-value">${rent.paymentMethod || tenant.paymentMethod}</span></div>` : ''}
            ${tenant.deposit != null && tenant.deposit !== '' ? `<div class="receipt-info-row"><span class="receipt-info-label">押金：</span><span class="receipt-info-value">$${Number(tenant.deposit).toLocaleString()}</span></div>` : ''}
            ${tenant.remarks ? `<div class="receipt-info-row"><span class="receipt-info-label">備註：</span><span class="receipt-info-value">${tenant.remarks}</span></div>` : ''}
        </div>
        <div class="receipt-amount">
            <div class="receipt-amount-label">租金金額</div>
            <div class="receipt-amount-value">$${rent.amount.toLocaleString()}</div>
        </div>
        <div class="receipt-footer">
            <p>此收據由租賃管理系統自動生成</p>
        </div>
    `;
    
    document.getElementById('receiptModal').classList.add('active');
}

function closeReceiptModal() {
    document.getElementById('receiptModal').classList.remove('active');
    currentReceiptRentId = null;
}

// 計算租期
function calculateRentPeriod(rentId) {
    const rent = rents.find(r => r.id === rentId);
    if (!rent) {
        return { startDate: '-', endDate: '-' };
    }
    
    // 查找該租客上一筆已繳費的記錄
    const tenantRents = rents
        .filter(r => r.tenantId === rent.tenantId && r.status === '已繳')
        .sort((a, b) => {
            const dateA = new Date(a.month + '-01');
            const dateB = new Date(b.month + '-01');
            return dateB - dateA; // 降序排列
        });
    
    let startDate;
    let endDate;
    
    if (tenantRents.length > 0) {
        // 找到上一筆記錄的月份
        const lastMonth = tenantRents[0].month;
        const [lastYear, lastMonthNum] = lastMonth.split('-').map(Number);
        
        // 計算該月的最後一天
        const lastDay = new Date(lastYear, lastMonthNum, 0).getDate();
        const lastDate = new Date(lastYear, lastMonthNum - 1, lastDay);
        
        // 開始日期 = 最後一日 + 1
        startDate = new Date(lastDate);
        startDate.setDate(startDate.getDate() + 1);
    } else {
        // 如果沒有上一筆記錄，使用當前記錄的月份第一天
        const [year, month] = rent.month.split('-').map(Number);
        startDate = new Date(year, month - 1, 1);
    }
    
    // 計算結束日期：若開始是1號則用當月月底；否則到下一個月同一日然後減一日
    const startDay = startDate.getDate();
    
    if (startDay === 1) {
        // 如果每月1號開始，則至當月月底
        endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
    } else {
        // 如果租期不是1號，則到下一個月同一日然後減一日
        endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate() - 1);
    }
    
    return {
        startDate: formatDateForReceipt(startDate),
        endDate: formatDateForReceipt(endDate)
    };
}

function formatDateForReceipt(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}年${month}月${day}日`;
}

// ========== 用戶管理 ==========
function loadUsers() {
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    const users = getStoredUsers();
    
    users.forEach(user => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${user.username}</td>
            <td>
                <button class="btn btn-edit" onclick="openChangePasswordModal('${user.username}')">修改密碼</button>
                ${user.username !== 'admin' ? `<button class="btn btn-danger" onclick="deleteUser('${user.username}')">刪除</button>` : ''}
            </td>
        `;
        tbody.appendChild(row);
    });
}

function openUserModal(username = null) {
    const modal = document.getElementById('userModal');
    const form = document.getElementById('userForm');
    const title = document.getElementById('userModalTitle');
    const confirmGroup = document.getElementById('confirmPasswordGroup');
    
    if (username) {
        // 編輯模式（目前不支援編輯用戶名，只支援修改密碼）
        closeUserModal();
        openChangePasswordModal(username);
        return;
    } else {
        // 新增模式
        title.textContent = '新增用戶';
        form.reset();
        document.getElementById('userId').value = '';
        confirmGroup.style.display = 'block';
        document.getElementById('userPassword').required = true;
        document.getElementById('userPasswordConfirm').required = true;
    }
    
    document.getElementById('userError').textContent = '';
    modal.classList.add('active');
}

function closeUserModal() {
    document.getElementById('userModal').classList.remove('active');
    document.getElementById('userError').textContent = '';
}

function saveUser(event) {
    event.preventDefault();
    const errEl = document.getElementById('userError');
    const username = document.getElementById('userUsername').value.trim();
    const password = document.getElementById('userPassword').value;
    const passwordConfirm = document.getElementById('userPasswordConfirm').value;
    
    if (!username) {
        errEl.textContent = '請輸入用戶名稱！';
        return;
    }
    
    if (password.length < 4) {
        errEl.textContent = '密碼長度至少需要 4 個字元！';
        return;
    }
    
    if (password !== passwordConfirm) {
        errEl.textContent = '兩次輸入的密碼不一致！';
        return;
    }
    
    const users = getStoredUsers();
    
    // 檢查用戶名是否已存在
    if (users.find(u => u.username === username)) {
        errEl.textContent = '該用戶名稱已存在！';
        return;
    }
    
    // 新增用戶
    users.push({ username, password });
    saveStoredUsers(users);
    
    errEl.textContent = '';
    closeUserModal();
    loadUsers();
    alert('用戶新增成功！');
}

function openChangePasswordModal(username) {
    const modal = document.getElementById('changePasswordModal');
    document.getElementById('changePasswordUsername').value = username;
    document.getElementById('changePasswordForm').reset();
    document.getElementById('changePasswordError').textContent = '';
    modal.classList.add('active');
}

function closeChangePasswordModal() {
    document.getElementById('changePasswordModal').classList.remove('active');
    document.getElementById('changePasswordError').textContent = '';
}

function changePassword(event) {
    event.preventDefault();
    const errEl = document.getElementById('changePasswordError');
    const username = document.getElementById('changePasswordUsername').value;
    const oldPassword = document.getElementById('oldPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const newPasswordConfirm = document.getElementById('newPasswordConfirm').value;
    
    if (newPassword.length < 4) {
        errEl.textContent = '新密碼長度至少需要 4 個字元！';
        return;
    }
    
    if (newPassword !== newPasswordConfirm) {
        errEl.textContent = '兩次輸入的新密碼不一致！';
        return;
    }
    
    const users = getStoredUsers();
    const userIndex = users.findIndex(u => u.username === username);
    
    if (userIndex === -1) {
        errEl.textContent = '找不到該用戶！';
        return;
    }
    
    // 驗證舊密碼
    if (users[userIndex].password !== oldPassword) {
        errEl.textContent = '舊密碼錯誤！';
        return;
    }
    
    // 更新密碼
    users[userIndex].password = newPassword;
    saveStoredUsers(users);
    
    errEl.textContent = '';
    closeChangePasswordModal();
    loadUsers();
    alert('密碼修改成功！');
}

function deleteUser(username) {
    if (username === 'admin') {
        alert('無法刪除管理員帳號！');
        return;
    }
    
    if (!confirm(`確定要刪除用戶「${username}」嗎？`)) {
        return;
    }
    
    const users = getStoredUsers();
    const filteredUsers = users.filter(u => u.username !== username);
    
    if (filteredUsers.length === 0) {
        alert('至少需要保留一個用戶！');
        return;
    }
    
    saveStoredUsers(filteredUsers);
    loadUsers();
    alert('用戶已刪除！');
}

// 將金額轉為英文大寫（港幣）
function amountToEnglishWords(num) {
    const n = Math.floor(Number(num) || 0);
    if (n === 0) return 'ZERO DOLLARS ONLY';
    const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
    const teens = ['TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    
    function toWords(x) {
        if (x >= 1000000) return toWords(Math.floor(x / 1000000)) + ' MILLION ' + toWords(x % 1000000);
        if (x >= 1000) return toWords(Math.floor(x / 1000)) + ' THOUSAND ' + toWords(x % 1000);
        if (x >= 100) return toWords(Math.floor(x / 100)) + ' HUNDRED ' + toWords(x % 100);
        if (x >= 20) return (tens[Math.floor(x / 10)] + ' ' + toWords(x % 10)).trim();
        if (x >= 10) return teens[x - 10];
        return ones[x] || '';
    }
    
    const words = toWords(n).replace(/\s+/g, ' ').trim();
    return words ? words + ' DOLLARS ONLY' : 'ZERO DOLLARS ONLY';
}

// 產生單張收據 HTML（正本或副本）
function buildA4ReceiptSection(label, data) {
    const dateStr = data.receiptDate.replace(/-/g, '/'); // YYYY-MM-DD -> YYYY/MM/DD
    const noStr = 'RC' + (data.receiptNo || '').replace(/\D/g, '').padStart(6, '0');
    const amountWords = amountToEnglishWords(data.amount);
    const amountNum = 'HK$' + Number(data.amount).toLocaleString('en-HK', { minimumFractionDigits: 2 });
    const periodText = `[由 ${data.periodStart} 至 ${data.periodEnd}] 租金`;
    const paymentMethod = data.paymentMethod || '';
    
    return `
        <div class="receipt-section">
            <div class="receipt-top">
                <span class="receipt-copy-label">${label}</span>
                <span class="receipt-title">收 RECEIPT 據</span>
                <span class="receipt-date">DATE: ${dateStr}</span>
            </div>
            <p class="receipt-no">NO: ${noStr}</p>
            <p class="receipt-received">Received from (茲收到): <u>${data.tenantName}</u></p>
            <p class="receipt-amount-words">the sum of H.K. Dollars (港幣): <u>${amountWords}</u></p>
            <p class="receipt-payment-of">in payment of (繳付):</p>
            <p class="receipt-address">${data.address}</p>
            <p class="receipt-period">${periodText}</p>
            <div class="receipt-amount-row">
                <span class="receipt-amount-box">${amountNum}</span>
                <span class="receipt-payment-by">付來: ${paymentMethod}</span>
            </div>
            <p class="receipt-remarks">備註 (Remarks): <u class="remarks-line">&nbsp;</u></p>
            <div class="receipt-signature">
                <u class="sig-line">&nbsp;</u>
                <p class="receipt-agent">經手人</p>
            </div>
        </div>
    `;
}

// 列印收據（A4 格式，正本／副本如圖）
function printReceipt() {
    const receiptDate = document.getElementById('receiptDate').value;
    if (!receiptDate) {
        alert('請選擇收據日期！');
        return;
    }
    
    const rent = rents.find(r => r.id === currentReceiptRentId);
    if (!rent) {
        alert('無收據資料可列印！');
        return;
    }
    
    const tenant = tenants.find(t => t.id === rent.tenantId);
    const owner = owners.find(o => o.id === rent.ownerId);
    if (!tenant || !owner) {
        alert('找不到租客或房東資料！');
        return;
    }
    
    let period;
    if (rent.periodStart && rent.periodEnd) {
        const startD = parseLocalDate(rent.periodStart);
        const endD = parseLocalDate(rent.periodEnd);
        period = (startD && endD) ? {
            startDate: formatDateForReceipt(startD),
            endDate: formatDateForReceipt(endD)
        } : calculateRentPeriod(currentReceiptRentId);
    } else {
        period = calculateRentPeriod(currentReceiptRentId);
    }
    
    const data = {
        receiptDate: receiptDate,
        receiptNo: rent.receiptNo,
        tenantName: tenant.name,
        address: tenant.address || '',
        periodStart: period.startDate,
        periodEnd: period.endDate,
        amount: rent.amount,
        paymentMethod: rent.paymentMethod || tenant.paymentMethod || ''
    };
    
    const originalHtml = buildA4ReceiptSection('正本', data);
    const copyHtml = buildA4ReceiptSection('副本', data);
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="zh-TW">
        <head>
            <meta charset="UTF-8">
            <title>租單收據</title>
            <style>
                @page { size: A4; margin: 15mm; }
                body { font-family: 'Microsoft JhengHei', 'SimSun', Arial, sans-serif; font-size: 14px; margin: 0; padding: 20px; box-sizing: border-box; }
                .a4-receipt { width: 210mm; min-height: 297mm; margin: 0 auto; box-sizing: border-box; }
                .receipt-section { width: 100%; margin-bottom: 40px; padding-bottom: 30px; border-bottom: 1px dashed #999; page-break-inside: avoid; }
                .receipt-section:last-child { border-bottom: none; }
                .receipt-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
                .receipt-copy-label { font-size: 16px; font-weight: bold; }
                .receipt-title { font-size: 22px; font-weight: bold; letter-spacing: 0.2em; }
                .receipt-date { font-size: 14px; }
                .receipt-no { margin: 4px 0 12px 0; font-size: 14px; }
                .receipt-received { margin: 6px 0; }
                .receipt-amount-words { margin: 6px 0; text-transform: uppercase; }
                .receipt-payment-of { margin: 10px 0 4px 0; }
                .receipt-address { margin: 2px 0; }
                .receipt-period { margin: 4px 0 12px 0; }
                .receipt-amount-row { display: flex; align-items: center; gap: 20px; margin: 12px 0; }
                .receipt-amount-box { border: 2px solid #000; padding: 8px 16px; font-size: 18px; font-weight: bold; min-width: 140px; }
                .receipt-payment-by { font-size: 14px; }
                .receipt-remarks { margin: 16px 0 8px 0; }
                .remarks-line, .sig-line { display: inline-block; min-width: 200px; border-bottom: 1px solid #000; }
                .receipt-signature { text-align: right; margin-top: 24px; }
                .receipt-agent { margin: 4px 0 0 0; font-size: 13px; }
                u { text-decoration: none; border-bottom: 1px solid #000; }
            </style>
        </head>
        <body>
            <div class="a4-receipt">
                ${originalHtml}
                ${copyHtml}
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(function() {
        printWindow.print();
        printWindow.close();
    }, 350);
}
