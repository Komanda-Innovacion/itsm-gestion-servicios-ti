import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTicketNotifications, type TicketNotification } from "@/hooks/useTicketNotifications";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { useNavigate } from "react-router-dom";

export function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useTicketNotifications();
  const navigate = useNavigate();

  const handleNotificationClick = (notification: TicketNotification) => {
    markAsRead(notification.id);
    const link =
      typeof notification.metadata?.link === "string" && notification.metadata.link
        ? notification.metadata.link
        : notification.ticket_id
          ? `/helpdesk/tickets/${notification.ticket_id}`
          : null;
    if (link) navigate(link);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Notificaciones"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-96 rounded-2xl border border-white/10 bg-[#131722] p-0 text-slate-200 shadow-2xl shadow-black/80"
      >
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-slate-100">Notificaciones</span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="rounded-md px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
            >
              Marcar todas como leídas
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="bg-white/[0.08]" />
        <ScrollArea className="h-[400px]">
          {notifications.length === 0 ? (
            <div className="p-4 text-center text-sm text-slate-500">
              No hay notificaciones
            </div>
          ) : (
            notifications.map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                onSelect={() => handleNotificationClick(notification)}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-none p-3 transition-colors hover:bg-white/[0.04] focus:bg-white/[0.04] focus:text-slate-100 data-[highlighted]:bg-white/[0.04]"
              >
                <div className="flex w-full items-start gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    {!notification.read && (
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"
                        aria-label="No leída"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      {notification.title && (
                        <p className="text-sm font-semibold leading-snug text-slate-100">
                          {notification.title}
                        </p>
                      )}
                      <p
                        className={`text-sm leading-snug text-slate-200 ${
                          notification.title ? "mt-0.5 text-slate-400" : "font-medium"
                        }`}
                      >
                        {notification.message}
                      </p>
                      {!notification.title && notification.metadata?.ticket_number && (
                        <p className="mt-1 text-xs text-slate-500">
                          Ticket #{notification.metadata.ticket_number}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                <span className="pl-4 text-xs text-slate-500">
                  {formatDistanceToNow(new Date(notification.created_at), {
                    addSuffix: true,
                    locale: es,
                  })}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
