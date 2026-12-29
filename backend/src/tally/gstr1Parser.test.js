const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) { if (request === 'nodemailer') return {}; if (request === './tallyService') return { requestTally: async () => ({ xml: '' }) }; if (request === './models/TallySettings' || request === './models/TallyComplianceConfig') return { findOne: () => ({ lean: async () => null }), findOneAndUpdate: async () => ({}) }; return originalLoad.call(this, request, parent, isMain); };
const { gstr1FromXml } = require('./complianceController');
Module._load = originalLoad;

test('extracts sales invoice, ledger tax and HSN item from nested Tally XML', () => {
 const xml = `<ENVELOPE><BODY><DATA><VOUCHER><DATE>20261201</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>INV-001</VOUCHERNUMBER><PARTYLEDGERNAME>ABC Pvt Ltd</PARTYLEDGERNAME><PARTYGSTIN>27ABCDE1234F1Z5</PARTYGSTIN><PLACEOFSUPPLY>Maharashtra</PLACEOFSUPPLY><GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE><ALLLEDGERENTRIES.LIST><LEDGERNAME>ABC Pvt Ltd</LEDGERNAME><AMOUNT>-1180.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Sales 18%</LEDGERNAME><AMOUNT>-1000.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output CGST</LEDGERNAME><AMOUNT>-90.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output SGST</LEDGERNAME><AMOUNT>-90.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>Consulting service</STOCKITEMNAME><GSTHSNCODE>9983</GSTHSNCODE><ACTUALQTY>1 Nos</ACTUALQTY><RATE>1000.00</RATE><AMOUNT>-1000.00</AMOUNT></ALLINVENTORYENTRIES.LIST></VOUCHER></DATA></BODY></ENVELOPE>`;
 const result = gstr1FromXml(xml);
 assert.equal(result.invoices.length, 1);
 assert.equal(result.invoices[0].section, 'B2B');
 assert.equal(result.invoices[0].invoiceValue, 1180);
 assert.equal(result.invoices[0].taxableValue, 1000);
 assert.equal(result.invoices[0].cgst, 90);
 assert.equal(result.invoices[0].sgst, 90);
 assert.equal(result.hsnSummary[0].hsnSac, '9983');
});

test('excludes cancelled vouchers and classifies unregistered interstate high-value sale', () => {
 const xml = `<VOUCHER><DATE>20261202</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>CANCEL</VOUCHERNUMBER><ISCANCELLED>Yes</ISCANCELLED></VOUCHER><VOUCHER><DATE>20261203</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>INV-2</VOUCHERNUMBER><PARTYLEDGERNAME>Walk-in customer</PARTYLEDGERNAME><PLACEOFSUPPLY>Inter State</PLACEOFSUPPLY><ALLLEDGERENTRIES.LIST><LEDGERNAME>Walk-in customer</LEDGERNAME><AMOUNT>-150000</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Sales</LEDGERNAME><AMOUNT>-150000</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER>`;
 const result = gstr1FromXml(xml);
 assert.equal(result.invoices.length, 1);
 assert.equal(result.invoices[0].section, 'B2CL');
});


test('does not double-count Tally ledger aliases and omits missing HSN placeholder rows', () => {
 const entries = `<ALLLEDGERENTRIES.LIST><LEDGERNAME>Ask Financial Holdings Private Limited</LEDGERNAME><AMOUNT>-16176</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Professional Fees-Notices</LEDGERNAME><AMOUNT>-13708</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output CGST @ 9%</LEDGERNAME><AMOUNT>-1234</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output SGST @ 9%</LEDGERNAME><AMOUNT>-1234</AMOUNT></ALLLEDGERENTRIES.LIST>`;
 const xml = `<VOUCHER><DATE>20261130</DATE><VOUCHERTYPENAME>Sales GST</VOUCHERTYPENAME><VOUCHERNUMBER>2026/11/0094</VOUCHERNUMBER><PARTYLEDGERNAME>Ask Financial Holdings Private Limited</PARTYLEDGERNAME><PARTYGSTIN>27AAICA6339F1ZM</PARTYGSTIN><PLACEOFSUPPLY>Maharashtra</PLACEOFSUPPLY>${entries}${entries.replaceAll('ALLLEDGERENTRIES.LIST','LEDGERENTRIES.LIST')}</VOUCHER>`;
 const result = gstr1FromXml(xml);
 assert.equal(result.invoices.length, 1);
 assert.equal(result.invoices[0].invoiceValue, 16176);
 assert.equal(result.invoices[0].taxableValue, 13708);
 assert.equal(result.invoices[0].cgst, 1234);
 assert.equal(result.invoices[0].sgst, 1234);
 assert.equal(result.totals.taxableValue, 13708);
 assert.equal(result.hsnSummary.length, 0);
});


test('resolves missing GSTIN, place of supply and HSN from Tally master maps', () => {
 const xml = `<VOUCHER><DATE>20261208</DATE><VOUCHERTYPENAME>Sales GST</VOUCHERTYPENAME><VOUCHERNUMBER>INV-100</VOUCHERNUMBER><PARTYLEDGERNAME>ASK Investment Managers Pvt Ltd.</PARTYLEDGERNAME><GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE><ALLLEDGERENTRIES.LIST><LEDGERNAME>ASK Investment Managers Pvt Ltd.</LEDGERNAME><AMOUNT>-1180</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Professional Fees</LEDGERNAME><AMOUNT>-1000</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output CGST</LEDGERNAME><AMOUNT>-90</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Output SGST</LEDGERNAME><AMOUNT>-90</AMOUNT></ALLLEDGERENTRIES.LIST><ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>Professional Fees</STOCKITEMNAME><AMOUNT>-1000</AMOUNT><ACTUALQTY>1 Nos</ACTUALQTY></ALLINVENTORYENTRIES.LIST></VOUCHER>`;
 const result = gstr1FromXml(xml, {
  ledgerMap: new Map([['ask investment managers pvt ltd.', {GSTIN:'27ABCDE1234F1Z5',STATE:'Maharashtra',GSTREGISTRATIONTYPE:'Regular'}]]),
  stockMap: new Map([['professional fees', {HSNCODE:'9983',GSTTAXRATE:'18%'}]])
 });
 assert.equal(result.invoices[0].recipientGstin,'27ABCDE1234F1Z5');
 assert.equal(result.invoices[0].placeOfSupply,'Maharashtra');
 assert.equal(result.invoices[0].hsnSummary[0].hsnSac,'9983');
 assert.equal(result.invoices[0].hsnSummary[0].rate,18);
 assert.equal(result.invoices[0].issues.length,0);
});
