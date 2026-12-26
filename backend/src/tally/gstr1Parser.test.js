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
