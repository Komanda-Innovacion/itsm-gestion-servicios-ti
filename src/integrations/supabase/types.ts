export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      accounts: {
        Row: {
          commercial_name: string;
          created_at: string;
          financial_status: Database["public"]["Enums"]["account_financial_status"];
          id: string;
          legal_name: string | null;
          notes: string | null;
          rfc: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_name: string;
          created_at?: string;
          financial_status?: Database["public"]["Enums"]["account_financial_status"];
          id?: string;
          legal_name?: string | null;
          notes?: string | null;
          rfc?: string | null;
          updated_at?: string;
        };
        Update: {
          commercial_name?: string;
          created_at?: string;
          financial_status?: Database["public"]["Enums"]["account_financial_status"];
          id?: string;
          legal_name?: string | null;
          notes?: string | null;
          rfc?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      assets: {
        Row: {
          brand: string | null;
          business_unit_id: string | null;
          created_at: string | null;
          description: string;
          equipment_type_id: string | null;
          id: string;
          location_id: string | null;
          model: string | null;
          purchase_id: string | null;
          serial_number: string | null;
          status: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          brand?: string | null;
          business_unit_id?: string | null;
          created_at?: string | null;
          description: string;
          equipment_type_id?: string | null;
          id?: string;
          location_id?: string | null;
          model?: string | null;
          purchase_id?: string | null;
          serial_number?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Update: {
          brand?: string | null;
          business_unit_id?: string | null;
          created_at?: string | null;
          description?: string;
          equipment_type_id?: string | null;
          id?: string;
          location_id?: string | null;
          model?: string | null;
          purchase_id?: string | null;
          serial_number?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assets_business_unit_id_fkey";
            columns: ["business_unit_id"];
            isOneToOne: false;
            referencedRelation: "business_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assets_equipment_type_id_fkey";
            columns: ["equipment_type_id"];
            isOneToOne: false;
            referencedRelation: "equipment_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assets_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assets_purchase_id_fkey";
            columns: ["purchase_id"];
            isOneToOne: false;
            referencedRelation: "purchases";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          account_id: string;
          address: string | null;
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          operational_status: Database["public"]["Enums"]["branch_operational_status"];
          phone: string | null;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          address?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          operational_status?: Database["public"]["Enums"]["branch_operational_status"];
          phone?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          address?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          operational_status?: Database["public"]["Enums"]["branch_operational_status"];
          phone?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branches_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      business_units: {
        Row: {
          created_at: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      contact_branches: {
        Row: {
          branch_id: string;
          contact_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          contact_id: string;
          created_at?: string;
        };
        Update: {
          branch_id?: string;
          contact_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_branches_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_branches_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          account_id: string;
          all_branches_access: boolean;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          notes: string | null;
          phone: string | null;
          role: Database["public"]["Enums"]["contact_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          all_branches_access?: boolean;
          created_at?: string;
          email?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["contact_role"];
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          all_branches_access?: boolean;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["contact_role"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      equipment_types: {
        Row: {
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      helpdesk_clients: {
        Row: {
          business_unit_id: string | null;
          created_at: string | null;
          email: string;
          full_name: string;
          id: string;
          notes: string | null;
          phone: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_unit_id?: string | null;
          created_at?: string | null;
          email: string;
          full_name: string;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string | null;
        };
        Update: {
          business_unit_id?: string | null;
          created_at?: string | null;
          email?: string;
          full_name?: string;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "helpdesk_clients_business_unit_id_fkey";
            columns: ["business_unit_id"];
            isOneToOne: false;
            referencedRelation: "business_units";
            referencedColumns: ["id"];
          },
        ];
      };
      helpdesk_news: {
        Row: {
          author_id: string;
          content: string;
          created_at: string | null;
          id: string;
          published_at: string | null;
          title: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          content: string;
          created_at?: string | null;
          id?: string;
          published_at?: string | null;
          title: string;
          updated_at?: string | null;
        };
        Update: {
          author_id?: string;
          content?: string;
          created_at?: string | null;
          id?: string;
          published_at?: string | null;
          title?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "helpdesk_news_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      knowledge_articles: {
        Row: {
          author_id: string;
          category_id: string | null;
          content: string;
          created_at: string | null;
          id: string;
          published: boolean | null;
          title: string;
          updated_at: string | null;
          views: number | null;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          category_id?: string | null;
          content: string;
          created_at?: string | null;
          id?: string;
          published?: boolean | null;
          title: string;
          updated_at?: string | null;
          views?: number | null;
        };
        Update: {
          author_id?: string;
          category_id?: string | null;
          content?: string;
          created_at?: string | null;
          id?: string;
          published?: boolean | null;
          title?: string;
          updated_at?: string | null;
          views?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_articles_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "ticket_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      locations: {
        Row: {
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      policy_plans: {
        Row: {
          code: string;
          color_hex: string | null;
          created_at: string;
          description: string | null;
          icon_name: string | null;
          id: string;
          is_active: boolean;
          name: string;
          priority_weight: number;
          sla_resolution_hours: number;
          sla_response_minutes: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          color_hex?: string | null;
          created_at?: string;
          description?: string | null;
          icon_name?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          priority_weight?: number;
          sla_resolution_hours?: number;
          sla_response_minutes?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          color_hex?: string | null;
          created_at?: string;
          description?: string | null;
          icon_name?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          priority_weight?: number;
          sla_resolution_hours?: number;
          sla_response_minutes?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string | null;
          full_name: string | null;
          id: string;
          is_active: boolean | null;
          role: string | null;
          updated_at: string | null;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          full_name?: string | null;
          id: string;
          is_active?: boolean | null;
          role?: string | null;
          updated_at?: string | null;
          username?: string | null;
        };
        Update: {
          created_at?: string | null;
          full_name?: string | null;
          id?: string;
          is_active?: boolean | null;
          role?: string | null;
          updated_at?: string | null;
          username?: string | null;
        };
        Relationships: [];
      };
      purchases: {
        Row: {
          business_unit_id: string | null;
          created_at: string | null;
          date: string | null;
          id: string;
          supplier_id: string | null;
          total_sin_iva: number | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_unit_id?: string | null;
          created_at?: string | null;
          date?: string | null;
          id?: string;
          supplier_id?: string | null;
          total_sin_iva?: number | null;
          updated_at?: string | null;
        };
        Update: {
          business_unit_id?: string | null;
          created_at?: string | null;
          date?: string | null;
          id?: string;
          supplier_id?: string | null;
          total_sin_iva?: number | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchases_business_unit_id_fkey";
            columns: ["business_unit_id"];
            isOneToOne: false;
            referencedRelation: "business_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      service_policies: {
        Row: {
          auto_renew: boolean;
          branch_id: string;
          contract_reference: string | null;
          created_at: string;
          end_date: string | null;
          id: string;
          notes: string | null;
          policy_plan_id: string;
          start_date: string;
          status: Database["public"]["Enums"]["policy_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auto_renew?: boolean;
          branch_id: string;
          contract_reference?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          notes?: string | null;
          policy_plan_id: string;
          start_date?: string;
          status?: Database["public"]["Enums"]["policy_status"];
          updated_at?: string;
        };
        Update: {
          auto_renew?: boolean;
          branch_id?: string;
          contract_reference?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          notes?: string | null;
          policy_plan_id?: string;
          start_date?: string;
          status?: Database["public"]["Enums"]["policy_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_policies_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_policies_policy_plan_id_fkey";
            columns: ["policy_plan_id"];
            isOneToOne: false;
            referencedRelation: "policy_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      ticket_attachments: {
        Row: {
          file_name: string;
          file_path: string;
          file_size: number;
          file_type: string;
          id: string;
          ticket_id: string;
          uploaded_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          file_name: string;
          file_path: string;
          file_size: number;
          file_type: string;
          id?: string;
          ticket_id: string;
          uploaded_at?: string | null;
        };
        Update: {
          file_name?: string;
          file_path?: string;
          file_size?: number;
          file_type?: string;
          id?: string;
          ticket_id?: string;
          uploaded_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "v_tickets_prioritized_queue";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_categories: {
        Row: {
          color: string | null;
          created_at: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
        };
        Update: {
          color?: string | null;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      ticket_comments: {
        Row: {
          comment: string;
          created_at: string | null;
          id: string;
          is_internal: boolean | null;
          ticket_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          comment: string;
          created_at?: string | null;
          id?: string;
          is_internal?: boolean | null;
          ticket_id: string;
          user_id?: string | null;
        };
        Update: {
          comment?: string;
          created_at?: string | null;
          id?: string;
          is_internal?: boolean | null;
          ticket_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "v_tickets_prioritized_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_comments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_notifications: {
        Row: {
          created_at: string | null;
          id: string;
          message: string;
          metadata: Json | null;
          read: boolean | null;
          ticket_id: string;
          type: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          message: string;
          metadata?: Json | null;
          read?: boolean | null;
          ticket_id: string;
          type: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          message?: string;
          metadata?: Json | null;
          read?: boolean | null;
          ticket_id?: string;
          type?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_notifications_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_notifications_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "v_tickets_prioritized_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticket_notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          assigned_to: string | null;
          branch_id: string | null;
          calculated_priority: string | null;
          category_id: string | null;
          client_id: string;
          closed_at: string | null;
          contact_id: string | null;
          created_at: string | null;
          created_by: string | null;
          description: string;
          id: string;
          incident_severity: string | null;
          policy_tier_snapshot: string | null;
          priority: Database["public"]["Enums"]["ticket_priority"];
          requires_admin_clearance: boolean;
          sla_due_at: string | null;
          status: Database["public"]["Enums"]["ticket_status"];
          ticket_number: string;
          title: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          branch_id?: string | null;
          calculated_priority?: string | null;
          category_id?: string | null;
          client_id: string;
          closed_at?: string | null;
          contact_id?: string | null;
          created_at?: string | null;
          created_by?: string | null;
          description: string;
          id?: string;
          incident_severity?: string | null;
          policy_tier_snapshot?: string | null;
          priority?: Database["public"]["Enums"]["ticket_priority"];
          requires_admin_clearance?: boolean;
          sla_due_at?: string | null;
          status?: Database["public"]["Enums"]["ticket_status"];
          ticket_number: string;
          title: string;
          updated_at?: string | null;
        };
        Update: {
          assigned_to?: string | null;
          branch_id?: string | null;
          calculated_priority?: string | null;
          category_id?: string | null;
          client_id?: string;
          closed_at?: string | null;
          contact_id?: string | null;
          created_at?: string | null;
          created_by?: string | null;
          description?: string;
          id?: string;
          incident_severity?: string | null;
          policy_tier_snapshot?: string | null;
          priority?: Database["public"]["Enums"]["ticket_priority"];
          requires_admin_clearance?: boolean;
          sla_due_at?: string | null;
          status?: Database["public"]["Enums"]["ticket_status"];
          ticket_number?: string;
          title?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "ticket_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "helpdesk_clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      v_active_branch_policy: {
        Row: {
          account_id: string | null;
          account_is_delinquent: boolean | null;
          account_name: string | null;
          branch_id: string | null;
          branch_name: string | null;
          color_hex: string | null;
          contract_reference: string | null;
          end_date: string | null;
          icon_name: string | null;
          is_expired: boolean | null;
          policy_id: string | null;
          policy_name: string | null;
          policy_plan_id: string | null;
          policy_tier: string | null;
          priority_weight: number | null;
          sla_resolution_hours: number | null;
          sla_response_minutes: number | null;
          start_date: string | null;
          status: Database["public"]["Enums"]["policy_status"] | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "branches_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_policies_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_policies_policy_plan_id_fkey";
            columns: ["policy_plan_id"];
            isOneToOne: false;
            referencedRelation: "policy_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      v_tickets_prioritized_queue: {
        Row: {
          account_financial_status: Database["public"]["Enums"]["account_financial_status"] | null;
          account_name: string | null;
          assigned_to: string | null;
          branch_id: string | null;
          branch_name: string | null;
          branch_timezone: string | null;
          calculated_priority: string | null;
          category_id: string | null;
          client_id: string | null;
          contact_email: string | null;
          contact_id: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          contact_role: Database["public"]["Enums"]["contact_role"] | null;
          created_at: string | null;
          description: string | null;
          id: string | null;
          incident_severity: string | null;
          manual_priority: Database["public"]["Enums"]["ticket_priority"] | null;
          policy_color: string | null;
          policy_icon: string | null;
          policy_name: string | null;
          policy_tier_snapshot: string | null;
          policy_weight: number | null;
          priority_sort: number | null;
          requires_admin_clearance: boolean | null;
          sla_due_at: string | null;
          sla_overdue: boolean | null;
          status: Database["public"]["Enums"]["ticket_status"] | null;
          ticket_number: string | null;
          title: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "tickets_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "ticket_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "helpdesk_clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      calculate_ticket_priority: {
        Args: { p_branch_id: string; p_incident_severity?: string };
        Returns: {
          account_is_delinquent: boolean;
          account_name: string;
          branch_name: string;
          calculated_priority: string;
          policy_color_hex: string;
          policy_icon_name: string;
          policy_is_expired: boolean;
          policy_name: string;
          policy_tier: string;
          priority_weight: number;
          requires_admin_clearance: boolean;
          sla_due_at: string;
        }[];
      };
      compute_policy_status: {
        Args: {
          p_end_date: string;
          p_start_date: string;
          p_status: Database["public"]["Enums"]["policy_status"];
        };
        Returns: Database["public"]["Enums"]["policy_status"];
      };
      create_contact_on_the_fly: {
        Args: {
          p_account_id?: string | null;
          p_all_branches_access?: boolean;
          p_branch_id?: string | null;
          p_email?: string | null;
          p_full_name: string;
          p_new_account_name?: string | null;
          p_new_branch_name?: string | null;
          p_notes?: string | null;
          p_phone?: string | null;
          p_role?: string;
        };
        Returns: {
          account_id: string;
          branch_id: string | null;
          contact_id: string;
        }[];
      };
      expire_overdue_policies: { Args: Record<PropertyKey, never>; Returns: number };
      get_contact_accessible_branches: {
        Args: { p_contact_id: string };
        Returns: {
          account_id: string;
          account_is_delinquent: boolean;
          account_name: string;
          branch_id: string;
          branch_name: string;
          is_expired: boolean;
          policy_color_hex: string;
          policy_icon_name: string;
          policy_name: string;
          policy_priority_weight: number;
          policy_sla_response_minutes: number;
          policy_status: string;
          policy_tier: string;
        }[];
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
    };
    Enums: {
      account_financial_status: "active" | "delinquent" | "suspended";
      branch_operational_status: "implementation" | "production" | "inactive";
      contact_role: "operator" | "manager" | "corporate" | "billing_approver";
      policy_status: "active" | "expired" | "pending_renewal";
      ticket_priority: "baja" | "media" | "alta" | "critica";
      ticket_status: "nuevo" | "abierto" | "pendiente" | "cerrado";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_financial_status: ["active", "delinquent", "suspended"],
      branch_operational_status: ["implementation", "production", "inactive"],
      contact_role: ["operator", "manager", "corporate", "billing_approver"],
      policy_status: ["active", "expired", "pending_renewal"],
      ticket_priority: ["baja", "media", "alta", "critica"],
      ticket_status: ["nuevo", "abierto", "pendiente", "cerrado"],
    },
  },
} as const;
