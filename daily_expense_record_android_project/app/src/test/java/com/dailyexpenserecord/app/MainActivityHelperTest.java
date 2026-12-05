package com.dailyexpenserecord.app;

import org.junit.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public class MainActivityHelperTest {

    @Test
    public void sanitizeFilename_stripsLeadingAndTrailingDotsSpacesAndInvalidChars() {
        assertEquals("daily_expense_record_export.json", MainActivity.sanitizeFilename(null));
        assertEquals("daily_expense_record_export.json", MainActivity.sanitizeFilename("   ...  "));
        assertEquals("backup_2026.json", MainActivity.sanitizeFilename("..backup:2026.json.  "));
        assertEquals("a_b_c.csv", MainActivity.sanitizeFilename("a/b\\c.csv"));
    }

    @Test
    public void sanitizeFilename_prefixesWindowsReservedDeviceNames() {
        assertEquals("_CON", MainActivity.sanitizeFilename("CON"));
        assertEquals("_nul.json", MainActivity.sanitizeFilename("..nul.json.. "));
        assertEquals("_COM1.csv", MainActivity.sanitizeFilename("COM1.csv"));
    }

    @Test
    public void sanitizeFilename_truncatesAndRemovesTrailingDotAfterTruncation() {
        String longName = "a".repeat(119) + ".json";
        String result = MainActivity.sanitizeFilename(longName);
        assertEquals(119, result.length());
        assertTrue(!result.endsWith("."));
    }

    @Test
    public void normalizeMimeType_stripsCharsetParametersAndHandlesEmpty() {
        assertEquals("text/csv", MainActivity.normalizeMimeType("text/csv;charset=utf-8;"));
        assertEquals("application/json", MainActivity.normalizeMimeType(" APPLICATION/JSON "));
        assertEquals("application/octet-stream", MainActivity.normalizeMimeType(null));
        assertEquals("application/octet-stream", MainActivity.normalizeMimeType("invalid"));
    }

    @Test
    public void sanitizePrintJobName_usesDocumentTitleOrFallback() {
        assertEquals("Daily_Expense_Report_2026-12",
                MainActivity.sanitizePrintJobName("Daily_Expense_Report_2026-12"));
        assertEquals("Daily_Expense_Record_Report", MainActivity.sanitizePrintJobName(""));
        assertEquals("Daily_Expense_Record_Report", MainActivity.sanitizePrintJobName(null));
        assertEquals("Report_2026", MainActivity.sanitizePrintJobName("..Report/2026.. "));
    }

    @Test
    public void resolveAcceptMimeTypes_mapsJsonAndCsvExtensionsCleanly() {
        String[] csvTypes = MainActivity.resolveAcceptMimeTypes(new String[]{".csv,text/csv"});
        assertNotNull(csvTypes);
        List<String> csvList = Arrays.asList(csvTypes);
        assertTrue(csvList.contains("text/csv"));
        assertTrue(csvList.contains("text/plain"));

        String[] jsonTypes = MainActivity.resolveAcceptMimeTypes(new String[]{".json,.enc.json"});
        assertNotNull(jsonTypes);
        List<String> jsonList = Arrays.asList(jsonTypes);
        assertTrue(jsonList.contains("application/json"));
        assertTrue(jsonList.contains("application/octet-stream"));

        assertNull(MainActivity.resolveAcceptMimeTypes(new String[]{"*/*"}));
        assertNull(MainActivity.resolveAcceptMimeTypes(null));
    }
}
