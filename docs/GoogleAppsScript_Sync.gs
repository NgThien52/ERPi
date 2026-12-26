/**
 * ============================================================================
 * ERPi — KỊCH BẢN ĐỒNG BỘ 2 CHIỀU THỜI GIAN THỰC VỚI GOOGLE SHEETS
 * Hướng dẫn cài đặt (3 bước):
 *   1. Mở Google Trang tính -> Tiện ích mở rộng (Extensions) -> Apps Script.
 *   2. Xóa mã mặc định, dán toàn bộ đoạn mã này vào và bấm Lưu (Ctrl + S).
 *   3. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment) ->
 *      Loại: Ứng dụng web (Web app) -> Người có quyền truy cập: Bất kỳ ai (Anyone)
 *      -> Sao chép URL Ứng dụng web dán vào mục Cài đặt trên ERPi.
 * ============================================================================
 */

var SHEET_SCHEMAS = {
  Kho_Vat_Tu: [
    'id',
    'updatedAt',
    'deleted',
    'lotCode',
    'name',
    'category',
    'supplier',
    'quantity',
    'minStock',
    'unitCost',
    'totalValue',
  ],
  Lap_Rap_BOM: [
    'id',
    'updatedAt',
    'deleted',
    'productCode',
    'productName',
    'quantity',
    'materialCost',
    'consumableFee',
    'unitCost',
    'suggestedPrice',
    'warrantyMonths',
    'note',
  ],
  Don_Hang: [
    'id',
    'updatedAt',
    'deleted',
    'orderCode',
    'createdAt',
    'customerName',
    'customerPhone',
    'shippingAddress',
    'itemsSummary',
    'carrier',
    'trackingCode',
    'productRevenue',
    'shippingFee',
    'discount',
    'totalCod',
    'cogs',
    'netProfit',
    'note',
  ],
};

function ensureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    var headers = SHEET_SCHEMAS[sheetName];
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setBackground('#DBEAFE');
      headerRange.setFontWeight('bold');
      headerRange.setFontColor('#1E293B');
      sheet.setFrozenRows(1);
    }
  });
  return ss;
}

function readSheetRows_(sheet, headers) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var rowObj = {};
    for (var j = 0; j < headers.length; j++) {
      rowObj[headers[j]] = values[i][j];
    }
    if (rowObj.id) {
      rows.push({ rowIndex: i + 2, data: rowObj });
    }
  }
  return rows;
}

function doPost(e) {
  try {
    var ss = ensureSheets_();
    var body = JSON.parse(e.postData.contents || '{}');
    var sheetsPayload = body.sheets || {};

    Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
      var incomingRows = sheetsPayload[sheetName];
      if (!Array.isArray(incomingRows)) return;

      var sheet = ss.getSheetByName(sheetName);
      var headers = SHEET_SCHEMAS[sheetName];
      var existing = readSheetRows_(sheet, headers);
      var indexById = {};
      existing.forEach(function (item) {
        indexById[String(item.data.id)] = item;
      });

      incomingRows.forEach(function (row) {
        if (!row || !row.id) return;
        var idKey = String(row.id);
        var incomingTs = Number(row.updatedAt || 0);
        var values = headers.map(function (h) {
          return row[h] !== undefined ? row[h] : '';
        });

        if (indexById[idKey]) {
          var existingTs = Number(indexById[idKey].data.updatedAt || 0);
          if (incomingTs >= existingTs) {
            sheet.getRange(indexById[idKey].rowIndex, 1, 1, headers.length).setValues([values]);
          }
        } else {
          sheet.appendRow(values);
        }
      });
    });

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, syncedAt: Date.now() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    var ss = ensureSheets_();
    var result = {};
    Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
      var sheet = ss.getSheetByName(sheetName);
      var headers = SHEET_SCHEMAS[sheetName];
      result[sheetName] = readSheetRows_(sheet, headers).map(function (item) {
        return item.data;
      });
    });

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, pulledAt: Date.now(), sheets: result })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Tự động cập nhật cột updatedAt khi người dùng chỉnh sửa trực tiếp trên Google Sheets
 */
function onEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var name = sheet.getName();
  if (!SHEET_SCHEMAS[name]) return;
  var row = e.range.getRow();
  if (row < 2) return;
  var headers = SHEET_SCHEMAS[name];
  var updatedCol = headers.indexOf('updatedAt') + 1;
  if (updatedCol > 0 && e.range.getColumn() !== updatedCol) {
    sheet.getRange(row, updatedCol).setValue(Date.now());
  }
}

/**
 * Sao lưu định kỳ hằng tuần: Nhân bản Google Trang tính hiện tại vào thư mục ERPi_Auto_Backups trên Google Drive
 */
function backupSpreadsheetToDrive() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folderName = 'ERPi_Auto_Backups';
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

  var dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var backupName = 'ERPi_Auto_Backup_' + dateStr;
  var file = DriveApp.getFileById(ss.getId());
  file.makeCopy(backupName, folder);
}

/**
 * Chạy hàm này 1 lần trong Apps Script Editor để cài lịch sao lưu tự động mỗi tuần
 */
function setupWeeklyBackupTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (t) {
    if (t.getHandlerFunction() === 'backupSpreadsheetToDrive') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('backupSpreadsheetToDrive')
    .timeBased()
    .everyWeeks(1)
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(2)
    .create();
}
