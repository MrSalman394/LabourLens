import { NotificationsCenterView } from "@/components/notifications/notifications-center";

export default function WorkerNotificationsPage() {
  return (
    <NotificationsCenterView
      dashboardHref="/worker/dashboard"
      messagesHref="/worker/messages"
      portalLabel="Worker Portal"
    />
  );
}
