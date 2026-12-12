import { useParams } from "react-router-dom";
import TransactionsPage from "./TransactionsPage";
import WorkflowPage from "./WorkflowPage";
import AssignmentTransactionsPage from "./AssignmentTransactionsPage";
import DailyTimeSheetPage from "./DailyTimeSheetPage";

const workflowKeys = new Set([
  "assignment-approval",
  "assignment-allotment",
  "daily-time-sheet",
  "daily-overtime-approval",
  "leave-application",
  "leave-approval"
]);

export default function TransactionRoute() {
  const { moduleKey } = useParams();
  if (["assignment-registration", "assignment-closing-opening"].includes(moduleKey)) return <AssignmentTransactionsPage />;
  if (["daily-time-sheet", "daily-overtime-approval"].includes(moduleKey)) return <DailyTimeSheetPage />;
  return workflowKeys.has(moduleKey) ? <WorkflowPage /> : <TransactionsPage />;
}
