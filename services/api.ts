import axios from "axios";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "/api/v1",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/login")
    ) {
      originalRequest._retry = true;
      try {
        // Attempt to refresh token
        const base =
          process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "/api/v1";

        await axios.post(`${base}/auth/refresh`, {}, { withCredentials: true });

        return api(originalRequest);
      } catch {
        if (typeof window !== "undefined") {
          document.cookie =
            "accessToken=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
          document.cookie =
            "refreshToken=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
          window.location.href = "/login?session=expired";
        }

        return Promise.reject(new Error("SESSION_EXPIRED"));
      }
    }

    return Promise.reject(error);
  },
);

export const registerFcmToken = async (token: string) => {
  const response = await api.post("/notifications/fcm-token", {
    token,
    portal: "registrations",
  });

  return response.data;
};

export const getMyNotifications = async (params?: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  category?: string;
}) => {
  const response = await api.get("/notifications", { params });

  return response.data;
};

export const getNotificationDetail = async (id: string) => {
  const response = await api.get(`/notifications/${id}`);

  return response.data;
};

export const markNotificationRead = async (id: string) => {
  const response = await api.patch(`/notifications/${id}/read`);

  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await api.patch("/notifications/read-all");

  return response.data;
};

export const sendAdminNotification = async (data: {
  title: string;
  summary?: string;
  body: string;
  audience:
    | "all"
    | "students"
    | "uncertified_students"
    | "lecturers"
    | "admins"
    | "specific";
  recipientIds?: string[];
  priority?: "normal" | "high" | "urgent";
  actionUrl?: string;
  actionLabel?: string;
}) => {
  const response = await api.post("/notifications/admin/send", data);

  return response.data;
};

export const getAdminSentNotifications = async () => {
  const response = await api.get("/notifications/admin/sent");

  return response.data;
};

export const getAdminNotificationRecipients = async (q?: string) => {
  const response = await api.get("/notifications/admin/recipients", {
    params: q ? { q } : undefined,
  });

  return response.data;
};

export const getAuthMe = async () => {
  const response = await api.get("/auth/me");

  return response.data;
};

export const getChatContacts = async () => {
  const response = await api.get("/chat/contacts");

  return response.data;
};

export const getMyChatRooms = async () => {
  const response = await api.get("/chat/rooms");

  return response.data;
};

export const createChatRoom = async (data: {
  name?: string;
  description?: string;
  type: "course" | "group" | "direct";
  courseId?: string;
  participantIds?: string[];
  isCourseWide?: boolean;
}) => {
  const response = await api.post("/chat/rooms", data);

  return response.data;
};

export const getRoomMessages = async (roomId: string) => {
  const response = await api.get(`/chat/rooms/${roomId}/messages`);

  return response.data;
};

export const sendRoomMessage = async (roomId: string, content: string) => {
  const response = await api.post(`/chat/rooms/${roomId}/messages`, {
    content,
  });

  return response.data;
};

export type CourseDocumentCategory =
  | "government_id"
  | "zanupf_card"
  | "certificate"
  | "academic_results"
  | "other";

export interface CourseDocumentRequirement {
  key?: string;
  label: string;
  category: CourseDocumentCategory;
  required: boolean;
  maxFiles: number;
}

export interface AcademicCoursePayload {
  code: string;
  title: string;
  description?: string;
  prerequisiteCourseIds?: string[];
  requiredDocuments?: CourseDocumentRequirement[];
  isActive?: boolean;
}

export function getAssetUrl(assetPath: string) {
  if (!assetPath) return "";
  if (assetPath.startsWith("http://") || assetPath.startsWith("https://")) {
    return assetPath;
  }
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(
    /\/api\/v1\/?$/,
    "",
  );

  return `${base}${assetPath.startsWith("/") ? assetPath : `/${assetPath}`}`;
}

export const getAcademicCourses = async () => {
  const response = await api.get("/academic-courses");

  return response.data;
};

export const createAcademicCourse = async (data: AcademicCoursePayload) => {
  const response = await api.post("/academic-courses", data);

  return response.data;
};

export const updateAcademicCourse = async (
  id: string,
  data: Partial<AcademicCoursePayload>,
) => {
  const response = await api.patch(`/academic-courses/${id}`, data);

  return response.data;
};

export const deleteAcademicCourse = async (id: string) => {
  const response = await api.delete(`/academic-courses/${id}`);

  return response.data;
};

export default api;
