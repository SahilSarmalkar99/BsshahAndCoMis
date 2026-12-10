import { useParams } from "react-router-dom";
import TransactionsPage from "./TransactionsPage";
import WorkflowPage from "./WorkflowPage";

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
  return workflowKeys.has(moduleKey) ? <WorkflowPage /> : <TransactionsPage />;
}
