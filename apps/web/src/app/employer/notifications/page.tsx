import { NotificationsCenterView } from "@/components/notifications/notifications-center";

export default function EmployerNotificationsPage() {
  return (
    <NotificationsCenterView
      dashboardHref="/employer/dashboard"
      messagesHref="/employer/messages"
      portalLabel="Employer Portal"
    />
  );
}
