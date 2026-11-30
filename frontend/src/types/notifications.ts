export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  date: string;
  reference_type: string;
  reference_id: string;
  is_read: boolean;
  created_at: string;
}
