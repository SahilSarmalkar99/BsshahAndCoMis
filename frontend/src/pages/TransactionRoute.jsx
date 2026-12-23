import { useParams } from "react-router-dom";
import TransactionsPage from "./TransactionsPage";
import WorkflowPage from "./WorkflowPage";
import AssignmentTransactionsPage from "./AssignmentTransactionsPage";
import DailyTimeSheetPage from "./DailyTimeSheetPage";
import ExpenseVoucherPage from "./ExpenseVoucherPage";
import BillingPage from "./BillingPage";
import ClientPdfPackPage from "./ClientPdfPackPage";
import BillingPdfGenerationPage from "./BillingPdfGenerationPage";
import ExcelToPdfPage from "./ExcelToPdfPage";
import WordToPdfPage from "./WordToPdfPage";

const workflowKeys = new Set([
  "assignment-approval",
  "assignment-allotment",
  "general-work-allotment",
  "daily-time-sheet",
  "daily-overtime-approval",
  "leave-application",
  "leave-approval"
]);

export default function TransactionRoute() {
  const { moduleKey } = useParams();
  if (["assignment-registration", "assignment-closing-opening"].includes(moduleKey)) return <AssignmentTransactionsPage />;
  if (["daily-time-sheet", "daily-overtime-approval"].includes(moduleKey)) return <DailyTimeSheetPage />;
  if (["expense-voucher", "expense-voucher-approval"].includes(moduleKey)) return <ExpenseVoucherPage />;
  if (moduleKey === "billing") return <BillingPage />;
  if (moduleKey === "client-pdf-pack") return <ClientPdfPackPage />;
  if (moduleKey === "billing-pdf-generation") return <BillingPdfGenerationPage />;
  if (moduleKey === "excel-to-pdf") return <ExcelToPdfPage />;
  if (moduleKey === "word-to-pdf") return <WordToPdfPage />;
  return workflowKeys.has(moduleKey) ? <WorkflowPage /> : <TransactionsPage />;
}
