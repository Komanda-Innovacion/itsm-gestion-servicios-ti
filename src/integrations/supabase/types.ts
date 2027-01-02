export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          commercial_name: string
          created_at: string
          financial_status: Database["public"]["Enums"]["account_financial_status"]
          id: string
          legal_name: string | null
          notes: string | null
          rfc: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commercial_name: string
          created_at?: string
          financial_status?: Database["public"]["Enums"]["account_financial_status"]
          id?: string
          legal_name?: string | null
          notes?: string | null
          rfc?: string | null
          updated_at?: string
        }
        Update: {
          commercial_name?: string
          created_at?: string
          financial_status?: Database["public"]["Enums"]["account_financial_status"]
          id?: string
          legal_name?: string | null
          notes?: string | null
          rfc?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      activity_report_template_items: {
        Row: {
          created_at: string
          description: string | null
          id: string
          position: number
          template_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          template_id: string
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_report_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "activity_report_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_report_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      acuerdo_adjuntos: {
        Row: {
          acuerdo_id: string
          created_at: string | null
          id: string
          nombre_archivo: string
          tamano_bytes: number | null
          tipo_archivo: string
          url: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acuerdo_id: string
          created_at?: string | null
          id?: string
          nombre_archivo: string
          tamano_bytes?: number | null
          tipo_archivo: string
          url: string
          user_id?: string | null
        }
        Update: {
          acuerdo_id?: string
          created_at?: string | null
          id?: string
          nombre_archivo?: string
          tamano_bytes?: number | null
          tipo_archivo?: string
          url?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_adjuntos_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdo_adjuntos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdo_comentarios: {
        Row: {
          acuerdo_id: string
          comentario: string
          created_at: string | null
          id: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acuerdo_id: string
          comentario: string
          created_at?: string | null
          id?: string
          tipo?: string
          user_id: string
        }
        Update: {
          acuerdo_id?: string
          comentario?: string
          created_at?: string | null
          id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_comentarios_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdo_comentarios_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdo_historial: {
        Row: {
          accion: string
          acuerdo_id: string
          created_at: string | null
          descripcion: string | null
          id: string
          user_id: string | null
          valor_anterior: string | null
          valor_nuevo: string | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          acuerdo_id: string
          created_at?: string | null
          descripcion?: string | null
          id?: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_nuevo?: string | null
        }
        Update: {
          accion?: string
          acuerdo_id?: string
          created_at?: string | null
          descripcion?: string | null
          id?: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_nuevo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_historial_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdo_historial_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdo_notificaciones: {
        Row: {
          acuerdo_id: string
          created_at: string | null
          enviado: boolean | null
          fecha_envio: string | null
          id: string
          tipo: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acuerdo_id: string
          created_at?: string | null
          enviado?: boolean | null
          fecha_envio?: string | null
          id?: string
          tipo: string
          user_id?: string | null
        }
        Update: {
          acuerdo_id?: string
          created_at?: string | null
          enviado?: boolean | null
          fecha_envio?: string | null
          id?: string
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_notificaciones_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdo_notificaciones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdo_participantes: {
        Row: {
          acuerdo_id: string
          created_at: string | null
          id: string
          rol: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acuerdo_id: string
          created_at?: string | null
          id?: string
          rol?: string | null
          user_id: string
        }
        Update: {
          acuerdo_id?: string
          created_at?: string | null
          id?: string
          rol?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_participantes_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdo_participantes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdo_relaciones: {
        Row: {
          acuerdo_id: string
          created_at: string | null
          entidad_id: string
          entidad_tipo: string
          id: string
        }
        ComputedFields: never
        Insert: {
          acuerdo_id: string
          created_at?: string | null
          entidad_id: string
          entidad_tipo: string
          id?: string
        }
        Update: {
          acuerdo_id?: string
          created_at?: string | null
          entidad_id?: string
          entidad_tipo?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "acuerdo_relaciones_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
        ]
      }
      acuerdos: {
        Row: {
          area: string | null
          created_at: string | null
          created_by: string
          descripcion: string | null
          estado: string
          fecha_completado: string | null
          fecha_compromiso: string | null
          fecha_creacion: string | null
          folio: string
          guest_responsable: string | null
          id: string
          observaciones: string | null
          origen: string
          origen_id: string | null
          porcentaje_avance: number | null
          prioridad: string
          proyecto: string | null
          responsable_principal: string | null
          titulo: string
          unidad_negocio_id: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          created_at?: string | null
          created_by: string
          descripcion?: string | null
          estado?: string
          fecha_completado?: string | null
          fecha_compromiso?: string | null
          fecha_creacion?: string | null
          folio: string
          guest_responsable?: string | null
          id?: string
          observaciones?: string | null
          origen: string
          origen_id?: string | null
          porcentaje_avance?: number | null
          prioridad?: string
          proyecto?: string | null
          responsable_principal?: string | null
          titulo: string
          unidad_negocio_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          area?: string | null
          created_at?: string | null
          created_by?: string
          descripcion?: string | null
          estado?: string
          fecha_completado?: string | null
          fecha_compromiso?: string | null
          fecha_creacion?: string | null
          folio?: string
          guest_responsable?: string | null
          id?: string
          observaciones?: string | null
          origen?: string
          origen_id?: string | null
          porcentaje_avance?: number | null
          prioridad?: string
          proyecto?: string | null
          responsable_principal?: string | null
          titulo?: string
          unidad_negocio_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acuerdos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdos_responsable_principal_fkey"
            columns: ["responsable_principal"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdos_unidad_negocio_id_fkey"
            columns: ["unidad_negocio_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acuerdos_unidad_negocio_id_fkey"
            columns: ["unidad_negocio_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "acuerdos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      article_feedback: {
        Row: {
          article_id: string
          created_at: string
          id: string
          user_id: string
          util: boolean
        }
        ComputedFields: never
        Insert: {
          article_id: string
          created_at?: string
          id?: string
          user_id: string
          util: boolean
        }
        Update: {
          article_id?: string
          created_at?: string
          id?: string
          user_id?: string
          util?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "article_feedback_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "article_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_transfer_approvals: {
        Row: {
          approval_role: Database["public"]["Enums"]["approval_role"]
          approver_id: string
          approver_name: string
          comments: string | null
          decided_at: string
          decision: Database["public"]["Enums"]["approval_decision"]
          id: string
          transfer_id: string
        }
        ComputedFields: never
        Insert: {
          approval_role?: Database["public"]["Enums"]["approval_role"]
          approver_id: string
          approver_name: string
          comments?: string | null
          decided_at?: string
          decision: Database["public"]["Enums"]["approval_decision"]
          id?: string
          transfer_id: string
        }
        Update: {
          approval_role?: Database["public"]["Enums"]["approval_role"]
          approver_id?: string
          approver_name?: string
          comments?: string | null
          decided_at?: string
          decision?: Database["public"]["Enums"]["approval_decision"]
          id?: string
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_transfer_approvals_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfer_approvals_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "asset_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_transfer_events: {
        Row: {
          comments: string | null
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          transfer_id: string
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          transfer_id: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          comments?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          transfer_id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_transfer_events_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "asset_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfer_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_transfers: {
        Row: {
          additional_notes: string | null
          approval_comments: string | null
          approval_date: string | null
          approvals_count: number
          approved_by: string | null
          approved_by_name: string | null
          asset_description: string
          asset_id: string
          cancel_reason: string | null
          canceled_by: string | null
          completed_by: string | null
          completed_date: string | null
          created_at: string
          effective_date: string | null
          evidence_files: NonNullable<Json>
          executed_by: string | null
          expected_return_date: string | null
          from_business_unit_id: string | null
          from_business_unit_name: string
          from_custodian_id: string | null
          from_custodian_name: string | null
          from_location: string | null
          id: string
          reason: string
          related_purchase_id: string | null
          related_ticket_id: string | null
          request_date: string
          requested_by: string
          requested_by_name: string
          required_approvals: number
          status: Database["public"]["Enums"]["transfer_status"]
          to_business_unit_id: string
          to_business_unit_name: string
          to_custodian_id: string | null
          to_custodian_name: string | null
          to_location: string
          transfer_number: string
          transfer_type: Database["public"]["Enums"]["transfer_type"]
          updated_at: string
          urgency_level: Database["public"]["Enums"]["urgency_level"]
        }
        ComputedFields: never
        Insert: {
          additional_notes?: string | null
          approval_comments?: string | null
          approval_date?: string | null
          approvals_count?: number
          approved_by?: string | null
          approved_by_name?: string | null
          asset_description: string
          asset_id: string
          cancel_reason?: string | null
          canceled_by?: string | null
          completed_by?: string | null
          completed_date?: string | null
          created_at?: string
          effective_date?: string | null
          evidence_files?: NonNullable<Json>
          executed_by?: string | null
          expected_return_date?: string | null
          from_business_unit_id?: string | null
          from_business_unit_name: string
          from_custodian_id?: string | null
          from_custodian_name?: string | null
          from_location?: string | null
          id?: string
          reason: string
          related_purchase_id?: string | null
          related_ticket_id?: string | null
          request_date?: string
          requested_by: string
          requested_by_name: string
          required_approvals?: number
          status?: Database["public"]["Enums"]["transfer_status"]
          to_business_unit_id: string
          to_business_unit_name: string
          to_custodian_id?: string | null
          to_custodian_name?: string | null
          to_location: string
          transfer_number: string
          transfer_type: Database["public"]["Enums"]["transfer_type"]
          updated_at?: string
          urgency_level?: Database["public"]["Enums"]["urgency_level"]
        }
        Update: {
          additional_notes?: string | null
          approval_comments?: string | null
          approval_date?: string | null
          approvals_count?: number
          approved_by?: string | null
          approved_by_name?: string | null
          asset_description?: string
          asset_id?: string
          cancel_reason?: string | null
          canceled_by?: string | null
          completed_by?: string | null
          completed_date?: string | null
          created_at?: string
          effective_date?: string | null
          evidence_files?: NonNullable<Json>
          executed_by?: string | null
          expected_return_date?: string | null
          from_business_unit_id?: string | null
          from_business_unit_name?: string
          from_custodian_id?: string | null
          from_custodian_name?: string | null
          from_location?: string | null
          id?: string
          reason?: string
          related_purchase_id?: string | null
          related_ticket_id?: string | null
          request_date?: string
          requested_by?: string
          requested_by_name?: string
          required_approvals?: number
          status?: Database["public"]["Enums"]["transfer_status"]
          to_business_unit_id?: string
          to_business_unit_name?: string
          to_custodian_id?: string | null
          to_custodian_name?: string | null
          to_location?: string
          transfer_number?: string
          transfer_type?: Database["public"]["Enums"]["transfer_type"]
          updated_at?: string
          urgency_level?: Database["public"]["Enums"]["urgency_level"]
        }
        Relationships: [
          {
            foreignKeyName: "asset_transfers_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_canceled_by_fkey"
            columns: ["canceled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_executed_by_fkey"
            columns: ["executed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_from_business_unit_id_fkey"
            columns: ["from_business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_from_business_unit_id_fkey"
            columns: ["from_business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "asset_transfers_from_custodian_id_fkey"
            columns: ["from_custodian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_related_purchase_id_fkey"
            columns: ["related_purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_related_ticket_id_fkey"
            columns: ["related_ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_related_ticket_id_fkey"
            columns: ["related_ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_to_business_unit_id_fkey"
            columns: ["to_business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_transfers_to_business_unit_id_fkey"
            columns: ["to_business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "asset_transfers_to_custodian_id_fkey"
            columns: ["to_custodian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          brand: string
          business_unit_id: string | null
          created_at: string
          deactivation_date: string | null
          deactivation_reason: string | null
          description: string
          equipment_type_id: string | null
          hostname: string | null
          id: string
          ip_address: string | null
          is_transferable: boolean
          location_id: string | null
          model: string
          operating_system: string | null
          purchase_id: string | null
          rustdesk_id: string | null
          rustdesk_installed: boolean | null
          rustdesk_password: string | null
          serial_number: string
          status: string | null
          tiempo_garantia: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand: string
          business_unit_id?: string | null
          created_at?: string
          deactivation_date?: string | null
          deactivation_reason?: string | null
          description: string
          equipment_type_id?: string | null
          hostname?: string | null
          id?: string
          ip_address?: string | null
          is_transferable?: boolean
          location_id?: string | null
          model: string
          operating_system?: string | null
          purchase_id?: string | null
          rustdesk_id?: string | null
          rustdesk_installed?: boolean | null
          rustdesk_password?: string | null
          serial_number: string
          status?: string | null
          tiempo_garantia?: string | null
          updated_at?: string
        }
        Update: {
          brand?: string
          business_unit_id?: string | null
          created_at?: string
          deactivation_date?: string | null
          deactivation_reason?: string | null
          description?: string
          equipment_type_id?: string | null
          hostname?: string | null
          id?: string
          ip_address?: string | null
          is_transferable?: boolean
          location_id?: string | null
          model?: string
          operating_system?: string | null
          purchase_id?: string | null
          rustdesk_id?: string | null
          rustdesk_installed?: boolean | null
          rustdesk_password?: string | null
          serial_number?: string
          status?: string | null
          tiempo_garantia?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "assets_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_config: {
        Row: {
          alert_email: string | null
          auto_export_enabled: boolean | null
          auto_export_period: string | null
          enable_real_time: boolean | null
          id: number
          is_immutable: boolean | null
          retention_days: number | null
          sensitive_fields: Json | null
          slack_webhook_url: string | null
          track_reads: boolean | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alert_email?: string | null
          auto_export_enabled?: boolean | null
          auto_export_period?: string | null
          enable_real_time?: boolean | null
          id?: number
          is_immutable?: boolean | null
          retention_days?: number | null
          sensitive_fields?: Json | null
          slack_webhook_url?: string | null
          track_reads?: boolean | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          alert_email?: string | null
          auto_export_enabled?: boolean | null
          auto_export_period?: string | null
          enable_real_time?: boolean | null
          id?: number
          is_immutable?: boolean | null
          retention_days?: number | null
          sensitive_fields?: Json | null
          slack_webhook_url?: string | null
          track_reads?: boolean | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          additional_data: Json | null
          application_version: string | null
          change_reason: string | null
          correlation_id: string | null
          entity_description: string | null
          entity_id: string | null
          entity_type: string
          field_name: string | null
          id: number
          is_sensitive: boolean
          module: string
          new_value: string | null
          old_value: string | null
          session_id: string | null
          severity: string
          timestamp: string
          timezone: string
          user_agent: string | null
          user_id: number
          user_ip: string | null
          user_role: string
          username: string
        }
        ComputedFields: never
        Insert: {
          action: string
          additional_data?: Json | null
          application_version?: string | null
          change_reason?: string | null
          correlation_id?: string | null
          entity_description?: string | null
          entity_id?: string | null
          entity_type: string
          field_name?: string | null
          id?: number
          is_sensitive?: boolean
          module: string
          new_value?: string | null
          old_value?: string | null
          session_id?: string | null
          severity?: string
          timestamp?: string
          timezone?: string
          user_agent?: string | null
          user_id: number
          user_ip?: string | null
          user_role: string
          username: string
        }
        Update: {
          action?: string
          additional_data?: Json | null
          application_version?: string | null
          change_reason?: string | null
          correlation_id?: string | null
          entity_description?: string | null
          entity_id?: string | null
          entity_type?: string
          field_name?: string | null
          id?: number
          is_sensitive?: boolean
          module?: string
          new_value?: string | null
          old_value?: string | null
          session_id?: string | null
          severity?: string
          timestamp?: string
          timezone?: string
          user_agent?: string | null
          user_id?: number
          user_ip?: string | null
          user_role?: string
          username?: string
        }
        Relationships: []
      }
      audit_log_archive: {
        Row: {
          action: string
          additional_data: Json | null
          application_version: string | null
          change_reason: string | null
          correlation_id: string | null
          entity_description: string | null
          entity_id: string | null
          entity_type: string
          field_name: string | null
          id: number
          is_sensitive: boolean
          module: string
          new_value: string | null
          old_value: string | null
          session_id: string | null
          severity: string
          timestamp: string
          timezone: string
          user_agent: string | null
          user_id: number
          user_ip: string | null
          user_role: string
          username: string
        }
        ComputedFields: never
        Insert: {
          action: string
          additional_data?: Json | null
          application_version?: string | null
          change_reason?: string | null
          correlation_id?: string | null
          entity_description?: string | null
          entity_id?: string | null
          entity_type: string
          field_name?: string | null
          id?: number
          is_sensitive?: boolean
          module: string
          new_value?: string | null
          old_value?: string | null
          session_id?: string | null
          severity?: string
          timestamp?: string
          timezone?: string
          user_agent?: string | null
          user_id: number
          user_ip?: string | null
          user_role: string
          username: string
        }
        Update: {
          action?: string
          additional_data?: Json | null
          application_version?: string | null
          change_reason?: string | null
          correlation_id?: string | null
          entity_description?: string | null
          entity_id?: string | null
          entity_type?: string
          field_name?: string | null
          id?: number
          is_sensitive?: boolean
          module?: string
          new_value?: string | null
          old_value?: string | null
          session_id?: string | null
          severity?: string
          timestamp?: string
          timezone?: string
          user_agent?: string | null
          user_id?: number
          user_ip?: string | null
          user_role?: string
          username?: string
        }
        Relationships: []
      }
      branches: {
        Row: {
          account_id: string
          address: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          operational_status: Database["public"]["Enums"]["branch_operational_status"]
          phone: string | null
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          operational_status?: Database["public"]["Enums"]["branch_operational_status"]
          phone?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          operational_status?: Database["public"]["Enums"]["branch_operational_status"]
          phone?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      business_units: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      contact_branches: {
        Row: {
          branch_id: string
          contact_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          contact_id: string
          created_at?: string
        }
        Update: {
          branch_id?: string
          contact_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_branches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_branches_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          account_id: string
          all_branches_access: boolean
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          notes: string | null
          phone: string | null
          role: Database["public"]["Enums"]["contact_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          all_branches_access?: boolean
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          notes?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["contact_role"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          all_branches_access?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["contact_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity_report_items: {
        Row: {
          comment: string | null
          completed: boolean
          created_at: string
          id: string
          position: number
          report_id: string
          template_item_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          completed?: boolean
          created_at?: string
          id?: string
          position?: number
          report_id: string
          template_item_id?: string | null
          title: string
        }
        Update: {
          comment?: string | null
          completed?: boolean
          created_at?: string
          id?: string
          position?: number
          report_id?: string
          template_item_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_activity_report_items_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "daily_activity_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_activity_report_items_template_item_id_fkey"
            columns: ["template_item_id"]
            isOneToOne: false
            referencedRelation: "activity_report_template_items"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity_report_photos: {
        Row: {
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          report_id: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          report_id: string
          uploaded_at?: string
        }
        Update: {
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          report_id?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_activity_report_photos_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "daily_activity_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity_reports: {
        Row: {
          created_at: string
          id: string
          report_date: string
          status: Database["public"]["Enums"]["activity_report_status"]
          summary: string | null
          template_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          report_date: string
          status?: Database["public"]["Enums"]["activity_report_status"]
          summary?: string | null
          template_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          report_date?: string
          status?: Database["public"]["Enums"]["activity_report_status"]
          summary?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_activity_reports_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "activity_report_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_activity_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_agent_releases: {
        Row: {
          checksum_sha256: string | null
          download_url: string | null
          id: string
          min_supported: boolean
          notes: string | null
          released_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          checksum_sha256?: string | null
          download_url?: string | null
          id?: string
          min_supported?: boolean
          notes?: string | null
          released_at?: string
          version: string
        }
        Update: {
          checksum_sha256?: string | null
          download_url?: string | null
          id?: string
          min_supported?: boolean
          notes?: string | null
          released_at?: string
          version?: string
        }
        Relationships: []
      }
      endpoint_alerts: {
        Row: {
          correlation_key: string
          endpoint_id: string
          first_seen_at: string
          id: string
          last_seen_at: string
          observed_value: string | null
          resolved_at: string | null
          rule_code: string
          severity: string
          status: string
          threshold_value: string | null
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          correlation_key: string
          endpoint_id: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          observed_value?: string | null
          resolved_at?: string | null
          rule_code: string
          severity?: string
          status?: string
          threshold_value?: string | null
          ticket_id?: string | null
        }
        Update: {
          correlation_key?: string
          endpoint_id?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          observed_value?: string | null
          resolved_at?: string | null
          rule_code?: string
          severity?: string
          status?: string
          threshold_value?: string | null
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_alerts_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_alerts_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
          {
            foreignKeyName: "endpoint_alerts_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_alerts_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_analytics_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      endpoint_drives: {
        Row: {
          drive_letter: string
          drive_type: string | null
          endpoint_id: string
          free_gb: number | null
          id: string
          label: string | null
          reported_at: string
          total_gb: number | null
          used_pct: number | null
        }
        ComputedFields: never
        Insert: {
          drive_letter: string
          drive_type?: string | null
          endpoint_id: string
          free_gb?: number | null
          id?: string
          label?: string | null
          reported_at?: string
          total_gb?: number | null
          used_pct?: number | null
        }
        Update: {
          drive_letter?: string
          drive_type?: string | null
          endpoint_id?: string
          free_gb?: number | null
          id?: string
          label?: string | null
          reported_at?: string
          total_gb?: number | null
          used_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_drives_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_drives_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoint_enroll_tokens: {
        Row: {
          business_unit_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          token_hash: string
          used_at: string | null
          used_by_endpoint: string | null
        }
        ComputedFields: never
        Insert: {
          business_unit_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          token_hash: string
          used_at?: string | null
          used_by_endpoint?: string | null
        }
        Update: {
          business_unit_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          token_hash?: string
          used_at?: string | null
          used_by_endpoint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_enroll_tokens_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_enroll_tokens_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "endpoint_enroll_tokens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_enroll_tokens_used_by_endpoint_fkey"
            columns: ["used_by_endpoint"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_enroll_tokens_used_by_endpoint_fkey"
            columns: ["used_by_endpoint"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoint_measurements: {
        Row: {
          created_at: string
          endpoint_id: string
          id: string
          kind: string
          measured_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint_id: string
          id?: string
          kind: string
          measured_at?: string
          payload?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          endpoint_id?: string
          id?: string
          kind?: string
          measured_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_measurements_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_measurements_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoint_risk_weights: {
        Row: {
          enabled: boolean
          factor: string
          kind: string
          label: string
          threshold_json: NonNullable<Json>
          weight: number
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          factor: string
          kind?: string
          label: string
          threshold_json?: NonNullable<Json>
          weight?: number
        }
        Update: {
          enabled?: boolean
          factor?: string
          kind?: string
          label?: string
          threshold_json?: NonNullable<Json>
          weight?: number
        }
        Relationships: []
      }
      endpoint_rule_executions: {
        Row: {
          action: string
          condition_summary: string
          detail: string | null
          endpoint_id: string | null
          executed_at: string
          id: string
          rule_code: string
          success: boolean
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          condition_summary: string
          detail?: string | null
          endpoint_id?: string | null
          executed_at?: string
          id?: string
          rule_code: string
          success?: boolean
          ticket_id?: string | null
        }
        Update: {
          action?: string
          condition_summary?: string
          detail?: string | null
          endpoint_id?: string | null
          executed_at?: string
          id?: string
          rule_code?: string
          success?: boolean
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_rule_executions_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_rule_executions_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
          {
            foreignKeyName: "endpoint_rule_executions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_rule_executions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_rules: {
        Row: {
          assign_to: string | null
          auto_ticket: boolean
          business_unit_ids: string[] | null
          category_id: string | null
          created_at: string
          description: string | null
          device_types: string[]
          enabled: boolean
          event_kind: string
          id: string
          immediate_security: boolean
          name: string
          persistence_minutes: number
          rule_code: string
          severity: string
          threshold_json: NonNullable<Json>
          ticket_priority: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assign_to?: string | null
          auto_ticket?: boolean
          business_unit_ids?: string[] | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          device_types?: string[]
          enabled?: boolean
          event_kind: string
          id?: string
          immediate_security?: boolean
          name: string
          persistence_minutes?: number
          rule_code: string
          severity?: string
          threshold_json?: NonNullable<Json>
          ticket_priority?: string
          updated_at?: string
        }
        Update: {
          assign_to?: string | null
          auto_ticket?: boolean
          business_unit_ids?: string[] | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          device_types?: string[]
          enabled?: boolean
          event_kind?: string
          id?: string
          immediate_security?: boolean
          name?: string
          persistence_minutes?: number
          rule_code?: string
          severity?: string
          threshold_json?: NonNullable<Json>
          ticket_priority?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_rules_assign_to_fkey"
            columns: ["assign_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_secrets: {
        Row: {
          endpoint_id: string
          fail_count: number
          issued_at: string
          last_used_at: string | null
          revoked: boolean
          secret_hash: string
        }
        ComputedFields: never
        Insert: {
          endpoint_id: string
          fail_count?: number
          issued_at?: string
          last_used_at?: string | null
          revoked?: boolean
          secret_hash: string
        }
        Update: {
          endpoint_id?: string
          fail_count?: number
          issued_at?: string
          last_used_at?: string | null
          revoked?: boolean
          secret_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_secrets_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: true
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_secrets_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: true
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoint_update_attempts: {
        Row: {
          attempted_at: string
          endpoint_id: string
          error_code: string | null
          error_message: string | null
          id: string
          kb: string | null
          reboot_required: boolean
          result: string
          update_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          endpoint_id: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          kb?: string | null
          reboot_required?: boolean
          result?: string
          update_id?: string | null
        }
        Update: {
          attempted_at?: string
          endpoint_id?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          kb?: string | null
          reboot_required?: boolean
          result?: string
          update_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_update_attempts_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_update_attempts_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoint_updates: {
        Row: {
          classification: string | null
          description: string | null
          detected_at: string
          endpoint_id: string
          id: string
          install_error: string | null
          install_state: string
          installed_at: string | null
          kb: string | null
          last_attempt_at: string | null
          published_at: string | null
          reboot_required: boolean
          severity: string | null
          title: string
          update_id: string | null
        }
        ComputedFields: never
        Insert: {
          classification?: string | null
          description?: string | null
          detected_at?: string
          endpoint_id: string
          id?: string
          install_error?: string | null
          install_state?: string
          installed_at?: string | null
          kb?: string | null
          last_attempt_at?: string | null
          published_at?: string | null
          reboot_required?: boolean
          severity?: string | null
          title: string
          update_id?: string | null
        }
        Update: {
          classification?: string | null
          description?: string | null
          detected_at?: string
          endpoint_id?: string
          id?: string
          install_error?: string | null
          install_state?: string
          installed_at?: string | null
          kb?: string | null
          last_attempt_at?: string | null
          published_at?: string | null
          reboot_required?: boolean
          severity?: string | null
          title?: string
          update_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_updates_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_updates_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_ticket_stats"
            referencedColumns: ["endpoint_id"]
          },
        ]
      }
      endpoints: {
        Row: {
          agent_id: string
          agent_status: string
          agent_version: string | null
          asset_id: string | null
          assigned_to: string | null
          bios_manufacturer: string | null
          bios_release_date: string | null
          bios_version: string | null
          business_unit_id: string | null
          comm_status: string
          cpu_cores: number | null
          cpu_model: string | null
          cpu_threads: number | null
          created_at: string
          critical_updates_count: number
          device_type: string
          domain_workgroup: string | null
          failed_updates_count: number
          hostname: string
          id: string
          last_boot_at: string | null
          last_collection_at: string | null
          last_seen_at: string | null
          location_id: string | null
          manufacturer: string | null
          min_free_pct: number | null
          model: string | null
          needs_review: boolean
          os_arch: string | null
          os_build: string | null
          os_edition: string | null
          os_name: string | null
          os_version: string | null
          pending_updates_count: number
          ram_free_mb: number | null
          ram_total_mb: number | null
          reboot_pending: boolean
          review_reason: string | null
          serial_number: string | null
          system_uuid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          agent_status?: string
          agent_version?: string | null
          asset_id?: string | null
          assigned_to?: string | null
          bios_manufacturer?: string | null
          bios_release_date?: string | null
          bios_version?: string | null
          business_unit_id?: string | null
          comm_status?: string
          cpu_cores?: number | null
          cpu_model?: string | null
          cpu_threads?: number | null
          created_at?: string
          critical_updates_count?: number
          device_type?: string
          domain_workgroup?: string | null
          failed_updates_count?: number
          hostname: string
          id?: string
          last_boot_at?: string | null
          last_collection_at?: string | null
          last_seen_at?: string | null
          location_id?: string | null
          manufacturer?: string | null
          min_free_pct?: number | null
          model?: string | null
          needs_review?: boolean
          os_arch?: string | null
          os_build?: string | null
          os_edition?: string | null
          os_name?: string | null
          os_version?: string | null
          pending_updates_count?: number
          ram_free_mb?: number | null
          ram_total_mb?: number | null
          reboot_pending?: boolean
          review_reason?: string | null
          serial_number?: string | null
          system_uuid?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          agent_status?: string
          agent_version?: string | null
          asset_id?: string | null
          assigned_to?: string | null
          bios_manufacturer?: string | null
          bios_release_date?: string | null
          bios_version?: string | null
          business_unit_id?: string | null
          comm_status?: string
          cpu_cores?: number | null
          cpu_model?: string | null
          cpu_threads?: number | null
          created_at?: string
          critical_updates_count?: number
          device_type?: string
          domain_workgroup?: string | null
          failed_updates_count?: number
          hostname?: string
          id?: string
          last_boot_at?: string | null
          last_collection_at?: string | null
          last_seen_at?: string | null
          location_id?: string | null
          manufacturer?: string | null
          min_free_pct?: number | null
          model?: string | null
          needs_review?: boolean
          os_arch?: string | null
          os_build?: string | null
          os_edition?: string | null
          os_name?: string | null
          os_version?: string | null
          pending_updates_count?: number
          ram_free_mb?: number | null
          ram_total_mb?: number | null
          reboot_pending?: boolean
          review_reason?: string | null
          serial_number?: string | null
          system_uuid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "endpoints_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoints_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoints_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "endpoints_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_types: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      factura_email_destinatarios: {
        Row: {
          activo: boolean | null
          created_at: string | null
          email: string
          id: string
          nombre: string
          rol: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          created_at?: string | null
          email: string
          id?: string
          nombre: string
          rol?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          created_at?: string | null
          email?: string
          id?: string
          nombre?: string
          rol?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      factura_entregas: {
        Row: {
          factura_id: string | null
          fecha_entrega: string | null
          fecha_recepcion: string | null
          id: string
          observaciones: string | null
          tipo_entrega: string
          usuario_entrega_id: string | null
          usuario_recibe_id: string | null
        }
        ComputedFields: never
        Insert: {
          factura_id?: string | null
          fecha_entrega?: string | null
          fecha_recepcion?: string | null
          id?: string
          observaciones?: string | null
          tipo_entrega: string
          usuario_entrega_id?: string | null
          usuario_recibe_id?: string | null
        }
        Update: {
          factura_id?: string | null
          fecha_entrega?: string | null
          fecha_recepcion?: string | null
          id?: string
          observaciones?: string | null
          tipo_entrega?: string
          usuario_entrega_id?: string | null
          usuario_recibe_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "factura_entregas_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: true
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
        ]
      }
      factura_estados: {
        Row: {
          created_at: string | null
          descripcion: string | null
          es_final: boolean | null
          es_inicial: boolean | null
          id: string
          nombre: string
          orden: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descripcion?: string | null
          es_final?: boolean | null
          es_inicial?: boolean | null
          id?: string
          nombre: string
          orden?: number
        }
        Update: {
          created_at?: string | null
          descripcion?: string | null
          es_final?: boolean | null
          es_inicial?: boolean | null
          id?: string
          nombre?: string
          orden?: number
        }
        Relationships: []
      }
      factura_historial: {
        Row: {
          accion: string
          comentario: string | null
          estado_anterior_id: string | null
          estado_nuevo_id: string | null
          factura_id: string | null
          id: string
          timestamp: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          comentario?: string | null
          estado_anterior_id?: string | null
          estado_nuevo_id?: string | null
          factura_id?: string | null
          id?: string
          timestamp?: string | null
          usuario_id?: string | null
        }
        Update: {
          accion?: string
          comentario?: string | null
          estado_anterior_id?: string | null
          estado_nuevo_id?: string | null
          factura_id?: string | null
          id?: string
          timestamp?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "factura_historial_estado_anterior_id_fkey"
            columns: ["estado_anterior_id"]
            isOneToOne: false
            referencedRelation: "factura_estados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_historial_estado_nuevo_id_fkey"
            columns: ["estado_nuevo_id"]
            isOneToOne: false
            referencedRelation: "factura_estados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_historial_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas: {
        Row: {
          archivo_pdf: string | null
          archivo_xml: string | null
          estado_actual_id: string | null
          fecha_factura: string
          fecha_registro: string | null
          fecha_validacion: string | null
          folio: string
          id: string
          monto: number
          numero_factura: string
          proveedor: string
          purchase_id: string | null
          tipo_compra: string
          updated_at: string | null
          usuario_registro_id: string | null
          usuario_valida_id: string | null
        }
        ComputedFields: never
        Insert: {
          archivo_pdf?: string | null
          archivo_xml?: string | null
          estado_actual_id?: string | null
          fecha_factura: string
          fecha_registro?: string | null
          fecha_validacion?: string | null
          folio: string
          id?: string
          monto: number
          numero_factura: string
          proveedor: string
          purchase_id?: string | null
          tipo_compra: string
          updated_at?: string | null
          usuario_registro_id?: string | null
          usuario_valida_id?: string | null
        }
        Update: {
          archivo_pdf?: string | null
          archivo_xml?: string | null
          estado_actual_id?: string | null
          fecha_factura?: string
          fecha_registro?: string | null
          fecha_validacion?: string | null
          folio?: string
          id?: string
          monto?: number
          numero_factura?: string
          proveedor?: string
          purchase_id?: string | null
          tipo_compra?: string
          updated_at?: string | null
          usuario_registro_id?: string | null
          usuario_valida_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facturas_estado_actual_id_fkey"
            columns: ["estado_actual_id"]
            isOneToOne: false
            referencedRelation: "factura_estados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_clients: {
        Row: {
          business_unit_id: string | null
          created_at: string | null
          email: string
          full_name: string
          has_global_asset_access: boolean | null
          id: string
          notes: string | null
          phone: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          business_unit_id?: string | null
          created_at?: string | null
          email: string
          full_name: string
          has_global_asset_access?: boolean | null
          id?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Update: {
          business_unit_id?: string | null
          created_at?: string | null
          email?: string
          full_name?: string
          has_global_asset_access?: boolean | null
          id?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_clients_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_clients_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
        ]
      }
      helpdesk_news: {
        Row: {
          author_id: string
          category_id: string | null
          content: string
          created_at: string | null
          id: string
          published_at: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category_id?: string | null
          content: string
          created_at?: string | null
          id?: string
          published_at?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          author_id?: string
          category_id?: string | null
          content?: string
          created_at?: string | null
          id?: string
          published_at?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_news_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_news_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_files: {
        Row: {
          external_url: string | null
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          purchase_id: string | null
          storage_backend: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          external_url?: string | null
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          purchase_id?: string | null
          storage_backend?: string
          uploaded_at?: string
        }
        Update: {
          external_url?: string | null
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          purchase_id?: string | null
          storage_backend?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_files_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_articles: {
        Row: {
          author_id: string
          category_id: string | null
          content: string
          converted_from_ticket: boolean | null
          created_at: string | null
          es_publico: boolean
          estado: string
          fecha_publicacion: string | null
          id: string
          published: boolean | null
          responsable_id: string | null
          source: string | null
          tags: string[] | null
          ticket_id: string | null
          title: string
          ultima_revision: string | null
          updated_at: string | null
          views: number | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category_id?: string | null
          content: string
          converted_from_ticket?: boolean | null
          created_at?: string | null
          es_publico?: boolean
          estado?: string
          fecha_publicacion?: string | null
          id?: string
          published?: boolean | null
          responsable_id?: string | null
          source?: string | null
          tags?: string[] | null
          ticket_id?: string | null
          title: string
          ultima_revision?: string | null
          updated_at?: string | null
          views?: number | null
        }
        Update: {
          author_id?: string
          category_id?: string | null
          content?: string
          converted_from_ticket?: boolean | null
          created_at?: string | null
          es_publico?: boolean
          estado?: string
          fecha_publicacion?: string | null
          id?: string
          published?: boolean | null
          responsable_id?: string | null
          source?: string | null
          tags?: string[] | null
          ticket_id?: string | null
          title?: string
          ultima_revision?: string | null
          updated_at?: string | null
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_responsable_id_fkey"
            columns: ["responsable_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_categories: {
        Row: {
          activo: boolean | null
          color: string | null
          created_at: string | null
          descripcion: string | null
          icono: string | null
          id: string
          nombre: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          color?: string | null
          created_at?: string | null
          descripcion?: string | null
          icono?: string | null
          id?: string
          nombre: string
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          color?: string | null
          created_at?: string | null
          descripcion?: string | null
          icono?: string | null
          id?: string
          nombre?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      knowledge_chunks: {
        Row: {
          contenido: string
          created_at: string | null
          document_id: string
          embedding: string | null
          id: string
          orden: number
        }
        ComputedFields: never
        Insert: {
          contenido: string
          created_at?: string | null
          document_id: string
          embedding?: string | null
          id?: string
          orden?: number
        }
        Update: {
          contenido?: string
          created_at?: string | null
          document_id?: string
          embedding?: string | null
          id?: string
          orden?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "knowledge_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_config: {
        Row: {
          clave: string
          created_at: string | null
          descripcion: string | null
          id: string
          tipo: string | null
          updated_at: string | null
          valor: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          created_at?: string | null
          descripcion?: string | null
          id?: string
          tipo?: string | null
          updated_at?: string | null
          valor: string
        }
        Update: {
          clave?: string
          created_at?: string | null
          descripcion?: string | null
          id?: string
          tipo?: string | null
          updated_at?: string | null
          valor?: string
        }
        Relationships: []
      }
      knowledge_documents: {
        Row: {
          archivo_nombre: string | null
          archivo_tamano: number | null
          archivo_tipo: string | null
          archivo_url: string | null
          categoria_id: string | null
          contenido_texto: string | null
          creado_por: string | null
          created_at: string | null
          descripcion: string | null
          estado: string | null
          etiquetas: string[] | null
          fecha_publicacion: string | null
          fuente_id: string | null
          id: string
          knowledge_article_id: string | null
          metadata: Json | null
          ticket_id: string | null
          tipo: string
          titulo: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          archivo_nombre?: string | null
          archivo_tamano?: number | null
          archivo_tipo?: string | null
          archivo_url?: string | null
          categoria_id?: string | null
          contenido_texto?: string | null
          creado_por?: string | null
          created_at?: string | null
          descripcion?: string | null
          estado?: string | null
          etiquetas?: string[] | null
          fecha_publicacion?: string | null
          fuente_id?: string | null
          id?: string
          knowledge_article_id?: string | null
          metadata?: Json | null
          ticket_id?: string | null
          tipo?: string
          titulo: string
          updated_at?: string | null
        }
        Update: {
          archivo_nombre?: string | null
          archivo_tamano?: number | null
          archivo_tipo?: string | null
          archivo_url?: string | null
          categoria_id?: string | null
          contenido_texto?: string | null
          creado_por?: string | null
          created_at?: string | null
          descripcion?: string | null
          estado?: string | null
          etiquetas?: string[] | null
          fecha_publicacion?: string | null
          fuente_id?: string | null
          id?: string
          knowledge_article_id?: string | null
          metadata?: Json | null
          ticket_id?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_documents_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "knowledge_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_documents_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_documents_fuente_id_fkey"
            columns: ["fuente_id"]
            isOneToOne: false
            referencedRelation: "knowledge_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_documents_knowledge_article_id_fkey"
            columns: ["knowledge_article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_feedback: {
        Row: {
          comentario: string | null
          created_at: string | null
          fue_util: boolean
          id: string
          query_id: string | null
          respuesta_id: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          comentario?: string | null
          created_at?: string | null
          fue_util: boolean
          id?: string
          query_id?: string | null
          respuesta_id?: string | null
          usuario_id?: string | null
        }
        Update: {
          comentario?: string | null
          created_at?: string | null
          fue_util?: boolean
          id?: string
          query_id?: string | null
          respuesta_id?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_feedback_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_queries: {
        Row: {
          confianza_promedio: number | null
          created_at: string | null
          documentos_utilizados: string[] | null
          fragmentos_utilizados: number | null
          fue_exitosa: boolean | null
          id: string
          modelo_utilizado: string | null
          pregunta: string
          respuesta: string | null
          tiempo_procesamiento_ms: number | null
          tokens_utilizados: number | null
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          confianza_promedio?: number | null
          created_at?: string | null
          documentos_utilizados?: string[] | null
          fragmentos_utilizados?: number | null
          fue_exitosa?: boolean | null
          id?: string
          modelo_utilizado?: string | null
          pregunta: string
          respuesta?: string | null
          tiempo_procesamiento_ms?: number | null
          tokens_utilizados?: number | null
          usuario_id?: string | null
        }
        Update: {
          confianza_promedio?: number | null
          created_at?: string | null
          documentos_utilizados?: string[] | null
          fragmentos_utilizados?: number | null
          fue_exitosa?: boolean | null
          id?: string
          modelo_utilizado?: string | null
          pregunta?: string
          respuesta?: string | null
          tiempo_procesamiento_ms?: number | null
          tokens_utilizados?: number | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_queries_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_sources: {
        Row: {
          created_at: string | null
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string | null
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      knowledge_tags: {
        Row: {
          created_at: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      login_history: {
        Row: {
          created_at: string
          email: string
          error_message: string | null
          id: string
          ip_address: string | null
          login_time: string
          success: boolean
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          error_message?: string | null
          id?: string
          ip_address?: string | null
          login_time?: string
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          error_message?: string | null
          id?: string
          ip_address?: string | null
          login_time?: string
          success?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      maintenance_checklist_items: {
        Row: {
          category: string
          checklist_id: string
          created_at: string
          description: string | null
          id: string
          is_required: boolean
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          category: string
          checklist_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_required?: boolean
          position?: number
          title: string
        }
        Update: {
          category?: string
          checklist_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_required?: boolean
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_checklist_items_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "maintenance_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_checklists: {
        Row: {
          created_at: string
          description: string | null
          equipment_type_id: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          equipment_type_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          equipment_type_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_checklists_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_drafts: {
        Row: {
          created_at: string
          elapsed_seconds: number
          general_notes: string | null
          id: string
          item_states: NonNullable<Json>
          last_saved_at: string
          schedule_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          elapsed_seconds?: number
          general_notes?: string | null
          id?: string
          item_states?: NonNullable<Json>
          last_saved_at?: string
          schedule_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          elapsed_seconds?: number
          general_notes?: string | null
          id?: string
          item_states?: NonNullable<Json>
          last_saved_at?: string
          schedule_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_drafts_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: true
            referencedRelation: "maintenance_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_drafts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_record_items: {
        Row: {
          checklist_item_id: string
          comment: string | null
          created_at: string
          id: string
          record_id: string
          status: Database["public"]["Enums"]["checklist_item_status"]
        }
        ComputedFields: never
        Insert: {
          checklist_item_id: string
          comment?: string | null
          created_at?: string
          id?: string
          record_id: string
          status?: Database["public"]["Enums"]["checklist_item_status"]
        }
        Update: {
          checklist_item_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          record_id?: string
          status?: Database["public"]["Enums"]["checklist_item_status"]
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_record_items_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "maintenance_checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_record_items_record_id_fkey"
            columns: ["record_id"]
            isOneToOne: false
            referencedRelation: "maintenance_records"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_records: {
        Row: {
          asset_id: string | null
          business_unit_id: string
          checklist_id: string
          created_at: string
          duration_minutes: number | null
          general_notes: string | null
          id: string
          performed_by: string | null
          performed_date: string
          photos: Json | null
          schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          business_unit_id: string
          checklist_id: string
          created_at?: string
          duration_minutes?: number | null
          general_notes?: string | null
          id?: string
          performed_by?: string | null
          performed_date?: string
          photos?: Json | null
          schedule_id?: string | null
        }
        Update: {
          asset_id?: string | null
          business_unit_id?: string
          checklist_id?: string
          created_at?: string
          duration_minutes?: number | null
          general_notes?: string | null
          id?: string
          performed_by?: string | null
          performed_date?: string
          photos?: Json | null
          schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_records_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "maintenance_records_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "maintenance_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "maintenance_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_schedules: {
        Row: {
          asset_id: string | null
          assigned_to: string | null
          business_unit_id: string
          checklist_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          scheduled_date: string
          started_at: string | null
          status: Database["public"]["Enums"]["maintenance_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          assigned_to?: string | null
          business_unit_id: string
          checklist_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          scheduled_date: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["maintenance_status"]
          updated_at?: string
        }
        Update: {
          asset_id?: string | null
          assigned_to?: string | null
          business_unit_id?: string
          checklist_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          scheduled_date?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["maintenance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_schedules_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_schedules_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_schedules_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_schedules_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "maintenance_schedules_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "maintenance_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_action_items: {
        Row: {
          acuerdo_id: string | null
          assigned_to: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string | null
          deadline: string | null
          description: string
          guest_assigned_to: string | null
          id: string
          meeting_id: string
          priority: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          acuerdo_id?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string | null
          deadline?: string | null
          description: string
          guest_assigned_to?: string | null
          id?: string
          meeting_id: string
          priority?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          acuerdo_id?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string
          guest_assigned_to?: string | null
          id?: string
          meeting_id?: string
          priority?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_action_items_acuerdo_id_fkey"
            columns: ["acuerdo_id"]
            isOneToOne: false
            referencedRelation: "acuerdos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_items_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_items_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_items_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meeting_minutes"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_action_maintenance: {
        Row: {
          action_item_id: string
          created_at: string | null
          id: string
          maintenance_id: string
        }
        ComputedFields: never
        Insert: {
          action_item_id: string
          created_at?: string | null
          id?: string
          maintenance_id: string
        }
        Update: {
          action_item_id?: string
          created_at?: string | null
          id?: string
          maintenance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_action_maintenance_action_item_id_fkey"
            columns: ["action_item_id"]
            isOneToOne: false
            referencedRelation: "meeting_action_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_maintenance_maintenance_id_fkey"
            columns: ["maintenance_id"]
            isOneToOne: false
            referencedRelation: "maintenance_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_action_tickets: {
        Row: {
          action_item_id: string
          created_at: string | null
          id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          action_item_id: string
          created_at?: string | null
          id?: string
          ticket_id: string
        }
        Update: {
          action_item_id?: string
          created_at?: string | null
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_action_tickets_action_item_id_fkey"
            columns: ["action_item_id"]
            isOneToOne: false
            referencedRelation: "meeting_action_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_tickets_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_action_tickets_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_agenda_items: {
        Row: {
          created_at: string | null
          description: string | null
          duration_minutes: number | null
          id: string
          meeting_id: string
          sort_order: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          id?: string
          meeting_id: string
          sort_order?: number | null
          title: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          id?: string
          meeting_id?: string
          sort_order?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_agenda_items_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meeting_minutes"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_attendees: {
        Row: {
          created_at: string | null
          guest_email: string | null
          guest_name: string | null
          id: string
          meeting_id: string
          role: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          meeting_id: string
          role?: string | null
          status?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          meeting_id?: string
          role?: string | null
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_attendees_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meeting_minutes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_minutes: {
        Row: {
          created_at: string | null
          created_by: string
          date: string
          decisions: string | null
          end_time: string | null
          id: string
          location: string | null
          meeting_scope: string
          meeting_type: string
          meeting_url: string | null
          next_meeting_date: string | null
          next_meeting_notes: string | null
          notes: string | null
          series_id: string | null
          signed_by: string | null
          status: string | null
          summary: string | null
          template_id: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by: string
          date: string
          decisions?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_scope?: string
          meeting_type?: string
          meeting_url?: string | null
          next_meeting_date?: string | null
          next_meeting_notes?: string | null
          notes?: string | null
          series_id?: string | null
          signed_by?: string | null
          status?: string | null
          summary?: string | null
          template_id?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          date?: string
          decisions?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_scope?: string
          meeting_type?: string
          meeting_url?: string | null
          next_meeting_date?: string | null
          next_meeting_notes?: string | null
          notes?: string | null
          series_id?: string | null
          signed_by?: string | null
          status?: string | null
          summary?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_minutes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_minutes_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "meeting_series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_minutes_signed_by_fkey"
            columns: ["signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_minutes_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "meeting_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_series: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          frequency: string | null
          id: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          frequency?: string | null
          id?: string
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          frequency?: string | null
          id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_templates: {
        Row: {
          created_at: string | null
          created_by: string | null
          default_agenda: Json | null
          default_location: string | null
          description: string | null
          id: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          default_agenda?: Json | null
          default_location?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          default_agenda?: Json | null
          default_location?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      module_settings: {
        Row: {
          actualizado_en: string
          actualizado_por: string | null
          habilitado: boolean
          module_key: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          actualizado_por?: string | null
          habilitado?: boolean
          module_key: string
        }
        Update: {
          actualizado_en?: string
          actualizado_por?: string | null
          habilitado?: boolean
          module_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_settings_actualizado_por_fkey"
            columns: ["actualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_report_logs: {
        Row: {
          error: string | null
          failed_count: number
          id: string
          month_end: string
          month_start: string
          recipients: string[]
          sent_at: string
          sent_count: number
          stats_snapshot: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          failed_count?: number
          id?: string
          month_end: string
          month_start: string
          recipients?: string[]
          sent_at?: string
          sent_count?: number
          stats_snapshot?: Json | null
          status?: string
        }
        Update: {
          error?: string | null
          failed_count?: number
          id?: string
          month_end?: string
          month_start?: string
          recipients?: string[]
          sent_at?: string
          sent_count?: number
          stats_snapshot?: Json | null
          status?: string
        }
        Relationships: []
      }
      monthly_report_settings: {
        Row: {
          enabled: boolean
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      newsletter_feedback: {
        Row: {
          created_at: string
          feedback: string | null
          id: string
          newsletter_id: string
          rating: number | null
          recipient_id: string | null
          ticket_avoided: boolean | null
          tracking_id: string
          was_helpful: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback?: string | null
          id?: string
          newsletter_id: string
          rating?: number | null
          recipient_id?: string | null
          ticket_avoided?: boolean | null
          tracking_id: string
          was_helpful?: boolean | null
        }
        Update: {
          created_at?: string
          feedback?: string | null
          id?: string
          newsletter_id?: string
          rating?: number | null
          recipient_id?: string | null
          ticket_avoided?: boolean | null
          tracking_id?: string
          was_helpful?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_feedback_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_feedback_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "newsletter_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_recipients: {
        Row: {
          click_count: number | null
          clicked_at: string | null
          client_id: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          newsletter_id: string
          open_count: number | null
          opened_at: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["newsletter_recipient_status"]
          tracking_id: string
        }
        ComputedFields: never
        Insert: {
          click_count?: number | null
          clicked_at?: string | null
          client_id?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          newsletter_id: string
          open_count?: number | null
          opened_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["newsletter_recipient_status"]
          tracking_id?: string
        }
        Update: {
          click_count?: number | null
          clicked_at?: string | null
          client_id?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          newsletter_id?: string
          open_count?: number | null
          opened_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["newsletter_recipient_status"]
          tracking_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_recipients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_recipients_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletters: {
        Row: {
          author_id: string
          category_id: string | null
          click_count: number | null
          content: string
          created_at: string
          id: string
          open_count: number | null
          recipients_count: number | null
          scheduled_at: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["newsletter_status"]
          subject: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category_id?: string | null
          click_count?: number | null
          content: string
          created_at?: string
          id?: string
          open_count?: number | null
          recipients_count?: number | null
          scheduled_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["newsletter_status"]
          subject: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category_id?: string | null
          click_count?: number | null
          content?: string
          created_at?: string
          id?: string
          open_count?: number | null
          recipients_count?: number | null
          scheduled_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["newsletter_status"]
          subject?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletters_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletters_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_codes: {
        Row: {
          code: string
          created_at: string
          email: string
          expires_at: string
          id: string
          updated_at: string
          used: boolean
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          updated_at?: string
          used?: boolean
          used_at?: string | null
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          updated_at?: string
          used?: boolean
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "password_reset_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      password_vaults: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          rotation_required: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          rotation_required?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          rotation_required?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      platform_identity: {
        Row: {
          actualizado_en: string
          frase_institucional: string | null
          id: boolean
          logo_claro: string | null
          logo_oscuro: string | null
          nombre_organizacion: string | null
          tema_predeterminado: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          frase_institucional?: string | null
          id?: boolean
          logo_claro?: string | null
          logo_oscuro?: string | null
          nombre_organizacion?: string | null
          tema_predeterminado?: string
        }
        Update: {
          actualizado_en?: string
          frase_institucional?: string | null
          id?: boolean
          logo_claro?: string | null
          logo_oscuro?: string | null
          nombre_organizacion?: string | null
          tema_predeterminado?: string
        }
        Relationships: []
      }
      policy_plans: {
        Row: {
          code: string
          color_hex: string | null
          created_at: string
          description: string | null
          icon_name: string | null
          id: string
          is_active: boolean
          name: string
          priority_weight: number
          sla_resolution_hours: number
          sla_response_minutes: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          color_hex?: string | null
          created_at?: string
          description?: string | null
          icon_name?: string | null
          id?: string
          is_active?: boolean
          name: string
          priority_weight?: number
          sla_resolution_hours?: number
          sla_response_minutes?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          color_hex?: string | null
          created_at?: string
          description?: string | null
          icon_name?: string | null
          id?: string
          is_active?: boolean
          name?: string
          priority_weight?: number
          sla_resolution_hours?: number
          sla_response_minutes?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      portal_chat_messages: {
        Row: {
          confianza: number | null
          contenido: string
          created_at: string
          fuentes: Json | null
          id: string
          modelo: string | null
          role: string
          session_id: string
          tokens_utilizados: number | null
        }
        ComputedFields: never
        Insert: {
          confianza?: number | null
          contenido: string
          created_at?: string
          fuentes?: Json | null
          id?: string
          modelo?: string | null
          role: string
          session_id: string
          tokens_utilizados?: number | null
        }
        Update: {
          confianza?: number | null
          contenido?: string
          created_at?: string
          fuentes?: Json | null
          id?: string
          modelo?: string | null
          role?: string
          session_id?: string
          tokens_utilizados?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "portal_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_chat_sessions: {
        Row: {
          created_at: string
          estado: string
          id: string
          resolucion_confirmada: boolean
          tema: string | null
          ticket_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: string
          id?: string
          resolucion_confirmada?: boolean
          tema?: string | null
          ticket_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          estado?: string
          id?: string
          resolucion_confirmada?: boolean
          tema?: string | null
          ticket_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_chat_sessions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_chat_sessions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_chat_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      predefined_responses: {
        Row: {
          content: string
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          full_name: string | null
          id: string
          is_active: boolean | null
          role: string | null
          updated_at: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean | null
          role?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean | null
          role?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Relationships: []
      }
      purchases: {
        Row: {
          created_at: string
          date: string
          id: string
          invoice: string
          supplier_id: string | null
          total_sin_iva: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          invoice: string
          supplier_id?: string | null
          total_sin_iva?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          invoice?: string
          supplier_id?: string | null
          total_sin_iva?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device_info: Json | null
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          device_info?: Json | null
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          device_info?: Json | null
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quiz_answers: {
        Row: {
          answered_at: string
          attempt_id: string
          earned_points: number
          id: string
          is_correct: boolean | null
          question_id: string
          response_ms: number
          selected_option_id: string | null
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          attempt_id: string
          earned_points?: number
          id?: string
          is_correct?: boolean | null
          question_id: string
          response_ms?: number
          selected_option_id?: string | null
        }
        Update: {
          answered_at?: string
          attempt_id?: string
          earned_points?: number
          id?: string
          is_correct?: boolean | null
          question_id?: string
          response_ms?: number
          selected_option_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "quiz_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_answers_selected_option_id_fkey"
            columns: ["selected_option_id"]
            isOneToOne: false
            referencedRelation: "quiz_options"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          client_id: string | null
          completed_at: string | null
          correct_count: number
          game_id: string
          id: string
          participant_email: string | null
          participant_name: string | null
          score: number
          started_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          completed_at?: string | null
          correct_count?: number
          game_id: string
          id?: string
          participant_email?: string | null
          participant_name?: string | null
          score?: number
          started_at?: string
          user_id?: string | null
        }
        Update: {
          client_id?: string | null
          completed_at?: string | null
          correct_count?: number
          game_id?: string
          id?: string
          participant_email?: string | null
          participant_name?: string | null
          score?: number
          started_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "quiz_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_client_invitations: {
        Row: {
          client_id: string
          completed_at: string | null
          created_at: string
          emailed_at: string | null
          game_id: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completed_at?: string | null
          created_at?: string
          emailed_at?: string | null
          game_id: string
          id?: string
          token?: string
        }
        Update: {
          client_id?: string
          completed_at?: string | null
          created_at?: string
          emailed_at?: string | null
          game_id?: string
          id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_client_invitations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_client_invitations_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "quiz_games"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_games: {
        Row: {
          access_code: string | null
          audience: string
          closes_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          enable_generic_link: boolean
          game_type: string
          id: string
          published_at: string | null
          randomize_questions: boolean
          show_leaderboard: boolean
          status: string
          time_per_question: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_code?: string | null
          audience?: string
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          enable_generic_link?: boolean
          game_type?: string
          id?: string
          published_at?: string | null
          randomize_questions?: boolean
          show_leaderboard?: boolean
          status?: string
          time_per_question?: number
          title: string
          updated_at?: string
        }
        Update: {
          access_code?: string | null
          audience?: string
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          enable_generic_link?: boolean
          game_type?: string
          id?: string
          published_at?: string | null
          randomize_questions?: boolean
          show_leaderboard?: boolean
          status?: string
          time_per_question?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_games_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_options: {
        Row: {
          created_at: string
          id: string
          is_correct: boolean
          option_text: string
          order_index: number
          question_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_correct?: boolean
          option_text: string
          order_index?: number
          question_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_correct?: boolean
          option_text?: string
          order_index?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          created_at: string
          game_id: string
          id: string
          image_url: string | null
          order_index: number
          points: number
          question_text: string
          question_type: string
          time_limit: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          image_url?: string | null
          order_index?: number
          points?: number
          question_text: string
          question_type?: string
          time_limit?: number | null
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          image_url?: string | null
          order_index?: number
          points?: number
          question_text?: string
          question_type?: string
          time_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "quiz_games"
            referencedColumns: ["id"]
          },
        ]
      }
      security_events: {
        Row: {
          created_at: string
          details: Json | null
          event_type: string
          id: string
          ip_address: string | null
          severity: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          event_type: string
          id?: string
          ip_address?: string | null
          severity: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: Json | null
          event_type?: string
          id?: string
          ip_address?: string | null
          severity?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      service_policies: {
        Row: {
          auto_renew: boolean
          branch_id: string
          contract_reference: string | null
          created_at: string
          end_date: string | null
          id: string
          notes: string | null
          policy_plan_id: string
          start_date: string
          status: Database["public"]["Enums"]["policy_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          branch_id: string
          contract_reference?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          policy_plan_id: string
          start_date?: string
          status?: Database["public"]["Enums"]["policy_status"]
          updated_at?: string
        }
        Update: {
          auto_renew?: boolean
          branch_id?: string
          contract_reference?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          policy_plan_id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["policy_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_policies_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_policies_policy_plan_id_fkey"
            columns: ["policy_plan_id"]
            isOneToOne: false
            referencedRelation: "policy_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      slow_requests: {
        Row: {
          attributes: Json | null
          created_at: string
          duration_ms: number
          http_method: string | null
          http_status_code: number | null
          http_url: string | null
          id: string
          operation: string
          route: string | null
          source: string
          span_id: string | null
          threshold_ms: number
          trace_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attributes?: Json | null
          created_at?: string
          duration_ms: number
          http_method?: string | null
          http_status_code?: number | null
          http_url?: string | null
          id?: string
          operation: string
          route?: string | null
          source?: string
          span_id?: string | null
          threshold_ms?: number
          trace_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          attributes?: Json | null
          created_at?: string
          duration_ms?: number
          http_method?: string | null
          http_status_code?: number | null
          http_url?: string | null
          id?: string
          operation?: string
          route?: string | null
          source?: string
          span_id?: string | null
          threshold_ms?: number
          trace_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "slow_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_attachments: {
        Row: {
          created_at: string
          external_url: string | null
          file_name: string
          id: string
          mime_type: string | null
          payment_id: string | null
          size_bytes: number | null
          storage_backend: string
          storage_path: string
          subido_por: string | null
          subscription_id: string
          tipo: Database["public"]["Enums"]["subscription_adjunto_tipo"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_url?: string | null
          file_name: string
          id?: string
          mime_type?: string | null
          payment_id?: string | null
          size_bytes?: number | null
          storage_backend?: string
          storage_path: string
          subido_por?: string | null
          subscription_id: string
          tipo?: Database["public"]["Enums"]["subscription_adjunto_tipo"]
        }
        Update: {
          created_at?: string
          external_url?: string | null
          file_name?: string
          id?: string
          mime_type?: string | null
          payment_id?: string | null
          size_bytes?: number | null
          storage_backend?: string
          storage_path?: string
          subido_por?: string | null
          subscription_id?: string
          tipo?: Database["public"]["Enums"]["subscription_adjunto_tipo"]
        }
        Relationships: [
          {
            foreignKeyName: "subscription_attachments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "subscription_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_attachments_subido_por_fkey"
            columns: ["subido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_attachments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_categories: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
          orden: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre: string
          orden?: number
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre?: string
          orden?: number
          updated_at?: string
        }
        Relationships: []
      }
      subscription_cron_runs: {
        Row: {
          alertas_generadas: number
          detalle: Json | null
          emails_enviados: number
          error: string | null
          estado: string
          fallos: number
          fecha_programada: string
          fin: string | null
          id: string
          inicio: string
          procesadas: number
          slack_enviados: number
        }
        ComputedFields: never
        Insert: {
          alertas_generadas?: number
          detalle?: Json | null
          emails_enviados?: number
          error?: string | null
          estado?: string
          fallos?: number
          fecha_programada: string
          fin?: string | null
          id?: string
          inicio?: string
          procesadas?: number
          slack_enviados?: number
        }
        Update: {
          alertas_generadas?: number
          detalle?: Json | null
          emails_enviados?: number
          error?: string | null
          estado?: string
          fallos?: number
          fecha_programada?: string
          fin?: string | null
          id?: string
          inicio?: string
          procesadas?: number
          slack_enviados?: number
        }
        Relationships: []
      }
      subscription_notification_logs: {
        Row: {
          asunto: string | null
          canal: Database["public"]["Enums"]["subscription_canal"]
          created_at: string
          dedupe_key: string
          destinatario: string | null
          error: string | null
          estado: Database["public"]["Enums"]["subscription_notif_estado"]
          evento: Database["public"]["Enums"]["subscription_evento"]
          fecha_enviada: string | null
          fecha_generada: string
          fecha_objetivo: string | null
          id: string
          intentos: number
          proximo_reintento: string | null
          respuesta: string | null
          rule_id: string | null
          subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          asunto?: string | null
          canal: Database["public"]["Enums"]["subscription_canal"]
          created_at?: string
          dedupe_key: string
          destinatario?: string | null
          error?: string | null
          estado?: Database["public"]["Enums"]["subscription_notif_estado"]
          evento: Database["public"]["Enums"]["subscription_evento"]
          fecha_enviada?: string | null
          fecha_generada?: string
          fecha_objetivo?: string | null
          id?: string
          intentos?: number
          proximo_reintento?: string | null
          respuesta?: string | null
          rule_id?: string | null
          subscription_id?: string | null
        }
        Update: {
          asunto?: string | null
          canal?: Database["public"]["Enums"]["subscription_canal"]
          created_at?: string
          dedupe_key?: string
          destinatario?: string | null
          error?: string | null
          estado?: Database["public"]["Enums"]["subscription_notif_estado"]
          evento?: Database["public"]["Enums"]["subscription_evento"]
          fecha_enviada?: string | null
          fecha_generada?: string
          fecha_objetivo?: string | null
          id?: string
          intentos?: number
          proximo_reintento?: string | null
          respuesta?: string | null
          rule_id?: string | null
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_notification_logs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "subscription_notification_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_notification_logs_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_notification_rules: {
        Row: {
          activo: boolean
          canales: Database["public"]["Enums"]["subscription_canal"][]
          categorias: string[]
          created_at: string
          dias_anticipacion: number | null
          evento: Database["public"]["Enums"]["subscription_evento"]
          id: string
          nombre: string
          prioridad: number
          recipients: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          canales?: Database["public"]["Enums"]["subscription_canal"][]
          categorias?: string[]
          created_at?: string
          dias_anticipacion?: number | null
          evento: Database["public"]["Enums"]["subscription_evento"]
          id?: string
          nombre: string
          prioridad?: number
          recipients?: string[]
          updated_at?: string
        }
        Update: {
          activo?: boolean
          canales?: Database["public"]["Enums"]["subscription_canal"][]
          categorias?: string[]
          created_at?: string
          dias_anticipacion?: number | null
          evento?: Database["public"]["Enums"]["subscription_evento"]
          id?: string
          nombre?: string
          prioridad?: number
          recipients?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      subscription_notification_templates: {
        Row: {
          activo: boolean
          asunto: string | null
          canal: Database["public"]["Enums"]["subscription_canal"]
          created_at: string
          cuerpo: string
          evento: Database["public"]["Enums"]["subscription_evento"]
          id: string
          titulo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          asunto?: string | null
          canal: Database["public"]["Enums"]["subscription_canal"]
          created_at?: string
          cuerpo: string
          evento: Database["public"]["Enums"]["subscription_evento"]
          id?: string
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          asunto?: string | null
          canal?: Database["public"]["Enums"]["subscription_canal"]
          created_at?: string
          cuerpo?: string
          evento?: Database["public"]["Enums"]["subscription_evento"]
          id?: string
          titulo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      subscription_payments: {
        Row: {
          created_at: string
          fecha_pago: string | null
          id: string
          importe: number
          metodo_pago: string | null
          moneda: string
          observaciones: string | null
          pago_status: Database["public"]["Enums"]["subscription_pago_status"]
          periodo_desde: string | null
          periodo_hasta: string | null
          referencia: string | null
          subscription_id: string
          updated_at: string
          usuario_registro: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fecha_pago?: string | null
          id?: string
          importe: number
          metodo_pago?: string | null
          moneda?: string
          observaciones?: string | null
          pago_status?: Database["public"]["Enums"]["subscription_pago_status"]
          periodo_desde?: string | null
          periodo_hasta?: string | null
          referencia?: string | null
          subscription_id: string
          updated_at?: string
          usuario_registro?: string | null
        }
        Update: {
          created_at?: string
          fecha_pago?: string | null
          id?: string
          importe?: number
          metodo_pago?: string | null
          moneda?: string
          observaciones?: string | null
          pago_status?: Database["public"]["Enums"]["subscription_pago_status"]
          periodo_desde?: string | null
          periodo_hasta?: string | null
          referencia?: string | null
          subscription_id?: string
          updated_at?: string
          usuario_registro?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_usuario_registro_fkey"
            columns: ["usuario_registro"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_providers: {
        Row: {
          activo: boolean
          contacto_email: string | null
          contacto_nombre: string | null
          contacto_telefono: string | null
          created_at: string
          id: string
          nombre: string
          notas: string | null
          razon_social: string | null
          supplier_id: string | null
          updated_at: string
          url_panel: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          contacto_email?: string | null
          contacto_nombre?: string | null
          contacto_telefono?: string | null
          created_at?: string
          id?: string
          nombre: string
          notas?: string | null
          razon_social?: string | null
          supplier_id?: string | null
          updated_at?: string
          url_panel?: string | null
        }
        Update: {
          activo?: boolean
          contacto_email?: string | null
          contacto_nombre?: string | null
          contacto_telefono?: string | null
          created_at?: string
          id?: string
          nombre?: string
          notas?: string | null
          razon_social?: string | null
          supplier_id?: string | null
          updated_at?: string
          url_panel?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_providers_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_recipients: {
        Row: {
          activo: boolean
          area: string | null
          categorias: string[]
          created_at: string
          email: string
          id: string
          nombre: string
          tipos_evento: Database["public"]["Enums"]["subscription_evento"][]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          area?: string | null
          categorias?: string[]
          created_at?: string
          email: string
          id?: string
          nombre: string
          tipos_evento?: Database["public"]["Enums"]["subscription_evento"][]
          updated_at?: string
        }
        Update: {
          activo?: boolean
          area?: string | null
          categorias?: string[]
          created_at?: string
          email?: string
          id?: string
          nombre?: string
          tipos_evento?: Database["public"]["Enums"]["subscription_evento"][]
          updated_at?: string
        }
        Relationships: []
      }
      subscription_senders: {
        Row: {
          activo: boolean
          created_at: string
          direccion: string
          id: string
          nombre: string
          updated_at: string
          uso: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          direccion: string
          id?: string
          nombre: string
          updated_at?: string
          uso?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          direccion?: string
          id?: string
          nombre?: string
          updated_at?: string
          uso?: string
        }
        Relationships: []
      }
      subscription_settings: {
        Row: {
          actualizado_por: string | null
          canal_email: boolean
          canal_slack: boolean
          default_sender_id: string | null
          eventos_activos: Database["public"]["Enums"]["subscription_evento"][]
          id: number
          updated_at: string
          zona_horaria: string
        }
        ComputedFields: never
        Insert: {
          actualizado_por?: string | null
          canal_email?: boolean
          canal_slack?: boolean
          default_sender_id?: string | null
          eventos_activos?: Database["public"]["Enums"]["subscription_evento"][]
          id?: number
          updated_at?: string
          zona_horaria?: string
        }
        Update: {
          actualizado_por?: string | null
          canal_email?: boolean
          canal_slack?: boolean
          default_sender_id?: string | null
          eventos_activos?: Database["public"]["Enums"]["subscription_evento"][]
          id?: number
          updated_at?: string
          zona_horaria?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_settings_actualizado_por_fkey"
            columns: ["actualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_settings_default_sender_id_fkey"
            columns: ["default_sender_id"]
            isOneToOne: false
            referencedRelation: "subscription_senders"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          business_unit_id: string | null
          categoria_id: string | null
          created_at: string
          created_by: string | null
          cuenta: string | null
          descripcion: string | null
          dias_periodicidad: number | null
          estado: Database["public"]["Enums"]["subscription_estado"]
          fecha_contratacion: string | null
          fecha_inicio: string | null
          fecha_proxima_renovacion: string | null
          fecha_vencimiento: string | null
          id: string
          importe: number
          impuestos_pct: number
          metodo_pago: string | null
          moneda: string
          nombre: string
          observaciones: string | null
          periodicidad: Database["public"]["Enums"]["subscription_periodicidad"]
          periodo_cancelacion_dias: number | null
          proveedor_id: string | null
          proximo_cargo: string | null
          referencia_contrato: string | null
          renovacion_automatica: boolean
          responsable_id: string | null
          updated_at: string
          url_panel: string | null
        }
        ComputedFields: never
        Insert: {
          business_unit_id?: string | null
          categoria_id?: string | null
          created_at?: string
          created_by?: string | null
          cuenta?: string | null
          descripcion?: string | null
          dias_periodicidad?: number | null
          estado?: Database["public"]["Enums"]["subscription_estado"]
          fecha_contratacion?: string | null
          fecha_inicio?: string | null
          fecha_proxima_renovacion?: string | null
          fecha_vencimiento?: string | null
          id?: string
          importe?: number
          impuestos_pct?: number
          metodo_pago?: string | null
          moneda?: string
          nombre: string
          observaciones?: string | null
          periodicidad?: Database["public"]["Enums"]["subscription_periodicidad"]
          periodo_cancelacion_dias?: number | null
          proveedor_id?: string | null
          proximo_cargo?: string | null
          referencia_contrato?: string | null
          renovacion_automatica?: boolean
          responsable_id?: string | null
          updated_at?: string
          url_panel?: string | null
        }
        Update: {
          business_unit_id?: string | null
          categoria_id?: string | null
          created_at?: string
          created_by?: string | null
          cuenta?: string | null
          descripcion?: string | null
          dias_periodicidad?: number | null
          estado?: Database["public"]["Enums"]["subscription_estado"]
          fecha_contratacion?: string | null
          fecha_inicio?: string | null
          fecha_proxima_renovacion?: string | null
          fecha_vencimiento?: string | null
          id?: string
          importe?: number
          impuestos_pct?: number
          metodo_pago?: string | null
          moneda?: string
          nombre?: string
          observaciones?: string | null
          periodicidad?: Database["public"]["Enums"]["subscription_periodicidad"]
          periodo_cancelacion_dias?: number | null
          proveedor_id?: string | null
          proximo_cargo?: string | null
          referencia_contrato?: string | null
          renovacion_automatica?: boolean
          responsable_id?: string | null
          updated_at?: string
          url_panel?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "subscriptions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "subscription_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "subscription_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_responsable_id_fkey"
            columns: ["responsable_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_contacts: {
        Row: {
          created_at: string
          email: string | null
          es_principal: boolean
          extension: string | null
          id: string
          nombre: string
          notas: string | null
          puesto: string | null
          supplier_id: string
          telefono: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          es_principal?: boolean
          extension?: string | null
          id?: string
          nombre: string
          notas?: string | null
          puesto?: string | null
          supplier_id: string
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          es_principal?: boolean
          extension?: string | null
          id?: string
          nombre?: string
          notas?: string | null
          puesto?: string | null
          supplier_id?: string
          telefono?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_contacts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          activo: boolean
          address: string | null
          ciudad: string | null
          codigo_postal: string | null
          condiciones_pago: string | null
          contact_person: string | null
          created_at: string
          direccion: string | null
          email: string | null
          email_general: string | null
          estado: string | null
          horario_atencion: string | null
          id: string
          name: string
          notas_soporte: string | null
          phone: string | null
          razon_social: string | null
          rfc: string | null
          sitio_web: string | null
          telefono_empresa: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          address?: string | null
          ciudad?: string | null
          codigo_postal?: string | null
          condiciones_pago?: string | null
          contact_person?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          email_general?: string | null
          estado?: string | null
          horario_atencion?: string | null
          id?: string
          name: string
          notas_soporte?: string | null
          phone?: string | null
          razon_social?: string | null
          rfc?: string | null
          sitio_web?: string | null
          telefono_empresa?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          address?: string | null
          ciudad?: string | null
          codigo_postal?: string | null
          condiciones_pago?: string | null
          contact_person?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          email_general?: string | null
          estado?: string | null
          horario_atencion?: string | null
          id?: string
          name?: string
          notas_soporte?: string | null
          phone?: string | null
          razon_social?: string | null
          rfc?: string | null
          sitio_web?: string | null
          telefono_empresa?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      telegram_sessions: {
        Row: {
          analysis_data: Json | null
          chat_id: number
          created_at: string | null
          photo_file_id: string | null
          session_data: Json | null
          state: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          analysis_data?: Json | null
          chat_id: number
          created_at?: string | null
          photo_file_id?: string | null
          session_data?: Json | null
          state?: string
          updated_at?: string | null
        }
        Update: {
          analysis_data?: Json | null
          chat_id?: number
          created_at?: string | null
          photo_file_id?: string | null
          session_data?: Json | null
          state?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      ticket_attachments: {
        Row: {
          external_url: string | null
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          storage_backend: string
          ticket_id: string
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          external_url?: string | null
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          storage_backend?: string
          ticket_id: string
          uploaded_at?: string | null
        }
        Update: {
          external_url?: string | null
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          storage_backend?: string
          ticket_id?: string
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_categories: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          keywords: string[] | null
          name: string
          requires_asset: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          keywords?: string[] | null
          name: string
          requires_asset?: boolean | null
          updated_at?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          keywords?: string[] | null
          name?: string
          requires_asset?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      ticket_category_corrections: {
        Row: {
          categoria_corregida_id: string | null
          categoria_sugerida_id: string | null
          comentario: string | null
          created_at: string | null
          fecha_correccion: string | null
          id: string
          ticket_id: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          categoria_corregida_id?: string | null
          categoria_sugerida_id?: string | null
          comentario?: string | null
          created_at?: string | null
          fecha_correccion?: string | null
          id?: string
          ticket_id: string
          usuario_id?: string | null
        }
        Update: {
          categoria_corregida_id?: string | null
          categoria_sugerida_id?: string | null
          comentario?: string | null
          created_at?: string | null
          fecha_correccion?: string | null
          id?: string
          ticket_id?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_category_corrections_categoria_corregida_id_fkey"
            columns: ["categoria_corregida_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_category_corrections_categoria_sugerida_id_fkey"
            columns: ["categoria_sugerida_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_category_corrections_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_category_corrections_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_category_corrections_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_comments: {
        Row: {
          comment: string
          created_at: string | null
          id: string
          is_internal: boolean | null
          metadata: Record<string, unknown> | null
          ticket_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          comment: string
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          metadata?: Record<string, unknown> | null
          ticket_id: string
          user_id?: string | null
        }
        Update: {
          comment?: string
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          metadata?: Record<string, unknown> | null
          ticket_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_email_settings: {
        Row: {
          actualizado_en: string
          actualizado_por: string | null
          envio_asignacion: boolean
          envio_asignacion_agente: boolean
          envio_cierre: boolean
          envio_recepcion: boolean
          envio_respuesta: boolean
          id: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          actualizado_por?: string | null
          envio_asignacion?: boolean
          envio_asignacion_agente?: boolean
          envio_cierre?: boolean
          envio_recepcion?: boolean
          envio_respuesta?: boolean
          id?: number
        }
        Update: {
          actualizado_en?: string
          actualizado_por?: string | null
          envio_asignacion?: boolean
          envio_asignacion_agente?: boolean
          envio_cierre?: boolean
          envio_recepcion?: boolean
          envio_respuesta?: boolean
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_email_settings_actualizado_por_fkey"
            columns: ["actualizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_history: {
        Row: {
          accion: string
          actor_nombre: string | null
          actor_tipo: string
          campo: string | null
          comment_id: string | null
          created_at: string
          detalle: string | null
          id: string
          metadata: NonNullable<Json>
          ticket_id: string
          user_id: string | null
          valor_anterior: string | null
          valor_nuevo: string | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          actor_nombre?: string | null
          actor_tipo?: string
          campo?: string | null
          comment_id?: string | null
          created_at?: string
          detalle?: string | null
          id?: string
          metadata?: NonNullable<Json>
          ticket_id: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_nuevo?: string | null
        }
        Update: {
          accion?: string
          actor_nombre?: string | null
          actor_tipo?: string
          campo?: string | null
          comment_id?: string | null
          created_at?: string
          detalle?: string | null
          id?: string
          metadata?: NonNullable<Json>
          ticket_id?: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_nuevo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_history_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "ticket_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_history_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_history_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_notifications: {
        Row: {
          created_at: string | null
          id: string
          message: string
          metadata: Json | null
          read: boolean | null
          ticket_id: string
          title: string | null
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          message: string
          metadata?: Json | null
          read?: boolean | null
          ticket_id: string
          title?: string | null
          type: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          message?: string
          metadata?: Json | null
          read?: boolean | null
          ticket_id?: string
          title?: string | null
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_notifications_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_notifications_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_phone_attentions: {
        Row: {
          activities_performed: string | null
          attention_type: string
          call_date: string
          call_duration_minutes: number | null
          call_end_time: string | null
          call_start_time: string | null
          created_at: string
          diagnosis: string | null
          id: string
          notes: string | null
          receiver_technician_id: string | null
          responsible_technician_id: string | null
          result: string
          solution_applied: string | null
          ticket_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activities_performed?: string | null
          attention_type?: string
          call_date?: string
          call_duration_minutes?: number | null
          call_end_time?: string | null
          call_start_time?: string | null
          created_at?: string
          diagnosis?: string | null
          id?: string
          notes?: string | null
          receiver_technician_id?: string | null
          responsible_technician_id?: string | null
          result: string
          solution_applied?: string | null
          ticket_id: string
          updated_at?: string
        }
        Update: {
          activities_performed?: string | null
          attention_type?: string
          call_date?: string
          call_duration_minutes?: number | null
          call_end_time?: string | null
          call_start_time?: string | null
          created_at?: string
          diagnosis?: string | null
          id?: string
          notes?: string | null
          receiver_technician_id?: string | null
          responsible_technician_id?: string | null
          result?: string
          solution_applied?: string | null
          ticket_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_phone_attentions_receiver_technician_id_fkey"
            columns: ["receiver_technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_phone_attentions_responsible_technician_id_fkey"
            columns: ["responsible_technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_phone_attentions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_phone_attentions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_satisfaction_surveys: {
        Row: {
          created_at: string
          feedback: string | null
          id: string
          rating: number
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback?: string | null
          id?: string
          rating: number
          ticket_id: string
        }
        Update: {
          created_at?: string
          feedback?: string | null
          id?: string
          rating?: number
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_satisfaction_surveys_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_satisfaction_surveys_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_tasks: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          position: number
          ticket_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          position?: number
          ticket_id: string
          title: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          position?: number
          ticket_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_tasks_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_tasks_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          asset_id: string | null
          assigned_to: string | null
          branch_id: string | null
          calculated_priority: string | null
          categoria_sugerida_id: string | null
          category_id: string | null
          channel: string | null
          client_id: string | null
          closed_at: string | null
          contact_id: string | null
          created_at: string | null
          created_by: string | null
          description: string
          description_html: string | null
          id: string
          incident_severity: string | null
          interaction_channel: string | null
          interaction_role: string | null
          merged_at: string | null
          merged_into: string | null
          policy_tier_snapshot: string | null
          priority: Database["public"]["Enums"]["ticket_priority"]
          requires_admin_clearance: boolean
          sender_email: string | null
          sender_name: string | null
          sla_due_at: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          ticket_number: string
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          assigned_to?: string | null
          branch_id?: string | null
          calculated_priority?: string | null
          categoria_sugerida_id?: string | null
          category_id?: string | null
          channel?: string | null
          client_id?: string | null
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description: string
          description_html?: string | null
          id?: string
          incident_severity?: string | null
          interaction_channel?: string | null
          interaction_role?: string | null
          merged_at?: string | null
          merged_into?: string | null
          policy_tier_snapshot?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          requires_admin_clearance?: boolean
          sender_email?: string | null
          sender_name?: string | null
          sla_due_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          ticket_number: string
          title: string
          updated_at?: string | null
        }
        Update: {
          asset_id?: string | null
          assigned_to?: string | null
          branch_id?: string | null
          calculated_priority?: string | null
          categoria_sugerida_id?: string | null
          category_id?: string | null
          channel?: string | null
          client_id?: string | null
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string
          description_html?: string | null
          id?: string
          incident_severity?: string | null
          interaction_channel?: string | null
          interaction_role?: string | null
          merged_at?: string | null
          merged_into?: string | null
          policy_tier_snapshot?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          requires_admin_clearance?: boolean
          sender_email?: string | null
          sender_name?: string | null
          sla_due_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          ticket_number?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "v_tickets_prioritized_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      toner_tracking: {
        Row: {
          asset_id: string | null
          business_unit_id: string | null
          calculated_yield: number | null
          created_at: string
          depletion_date: string | null
          final_counter: number | null
          id: string
          initial_counter: number | null
          installation_date: string | null
          notes: string | null
          printer_asset_id: string | null
          purchase_id: string | null
          status: string | null
          toner_cost: number | null
          toner_description: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          business_unit_id?: string | null
          calculated_yield?: never
          created_at?: string
          depletion_date?: string | null
          final_counter?: number | null
          id?: string
          initial_counter?: number | null
          installation_date?: string | null
          notes?: string | null
          printer_asset_id?: string | null
          purchase_id?: string | null
          status?: string | null
          toner_cost?: number | null
          toner_description?: string | null
          updated_at?: string
        }
        Update: {
          asset_id?: string | null
          business_unit_id?: string | null
          calculated_yield?: never
          created_at?: string
          depletion_date?: string | null
          final_counter?: number | null
          id?: string
          initial_counter?: number | null
          installation_date?: string | null
          notes?: string | null
          printer_asset_id?: string | null
          purchase_id?: string | null
          status?: string | null
          toner_cost?: number | null
          toner_description?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "toner_tracking_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "toner_tracking_printer_asset_id_fkey"
            columns: ["printer_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_number_sequences: {
        Row: {
          last_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          year: number
        }
        Update: {
          last_number?: number
          year?: number
        }
        Relationships: []
      }
      vault_invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invited_user_id: string
          iterations: number
          salt: string
          vault_id: string
          wrapped_dek: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invited_user_id: string
          iterations?: number
          salt: string
          vault_id: string
          wrapped_dek: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invited_user_id?: string
          iterations?: number
          salt?: string
          vault_id?: string
          wrapped_dek?: string
        }
        Relationships: [
          {
            foreignKeyName: "vault_invites_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "password_vaults"
            referencedColumns: ["id"]
          },
        ]
      }
      vault_item_versions: {
        Row: {
          change_reason: string | null
          changed_at: string
          changed_by: string | null
          id: number
          item_id: string
          password_enc: string
          version: number
        }
        ComputedFields: never
        Insert: {
          change_reason?: string | null
          changed_at?: string
          changed_by?: string | null
          id?: number
          item_id: string
          password_enc: string
          version: number
        }
        Update: {
          change_reason?: string | null
          changed_at?: string
          changed_by?: string | null
          id?: number
          item_id?: string
          password_enc?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "vault_item_versions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "vault_items"
            referencedColumns: ["id"]
          },
        ]
      }
      vault_items: {
        Row: {
          api_key_enc: string | null
          category: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          favorite: boolean
          folder: string
          id: string
          notes_enc: string | null
          password_enc: string
          search_blind_index: string | null
          tags: string[]
          title: string
          totp_seed_enc: string | null
          updated_at: string
          updated_by: string | null
          url: string | null
          username: string | null
          username_enc: string | null
          vault_id: string
        }
        ComputedFields: never
        Insert: {
          api_key_enc?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          favorite?: boolean
          folder?: string
          id?: string
          notes_enc?: string | null
          password_enc: string
          search_blind_index?: string | null
          tags?: string[]
          title: string
          totp_seed_enc?: string | null
          updated_at?: string
          updated_by?: string | null
          url?: string | null
          username?: string | null
          username_enc?: string | null
          vault_id: string
        }
        Update: {
          api_key_enc?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          favorite?: boolean
          folder?: string
          id?: string
          notes_enc?: string | null
          password_enc?: string
          search_blind_index?: string | null
          tags?: string[]
          title?: string
          totp_seed_enc?: string | null
          updated_at?: string
          updated_by?: string | null
          url?: string | null
          username?: string | null
          username_enc?: string | null
          vault_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vault_items_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "password_vaults"
            referencedColumns: ["id"]
          },
        ]
      }
      vault_key_envelopes: {
        Row: {
          algo: string
          created_at: string
          id: string
          iterations: number
          salt: string
          user_id: string
          vault_id: string
          wrapped_dek: string
        }
        ComputedFields: never
        Insert: {
          algo?: string
          created_at?: string
          id?: string
          iterations?: number
          salt: string
          user_id: string
          vault_id: string
          wrapped_dek: string
        }
        Update: {
          algo?: string
          created_at?: string
          id?: string
          iterations?: number
          salt?: string
          user_id?: string
          vault_id?: string
          wrapped_dek?: string
        }
        Relationships: [
          {
            foreignKeyName: "vault_key_envelopes_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "password_vaults"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_summary_logs: {
        Row: {
          error: string | null
          failed_count: number
          id: string
          recipients: string[]
          sent_at: string
          sent_count: number
          stats_snapshot: Json | null
          status: string
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          failed_count?: number
          id?: string
          recipients?: string[]
          sent_at?: string
          sent_count?: number
          stats_snapshot?: Json | null
          status?: string
          week_end: string
          week_start: string
        }
        Update: {
          error?: string | null
          failed_count?: number
          id?: string
          recipients?: string[]
          sent_at?: string
          sent_count?: number
          stats_snapshot?: Json | null
          status?: string
          week_end?: string
          week_start?: string
        }
        Relationships: []
      }
      weekly_summary_recipients: {
        Row: {
          activo: boolean
          created_at: string
          email: string
          id: string
          nombre: string
          receives_monthly: boolean
          receives_weekly: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          email: string
          id?: string
          nombre?: string
          receives_monthly?: boolean
          receives_weekly?: boolean
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          email?: string
          id?: string
          nombre?: string
          receives_monthly?: boolean
          receives_weekly?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      weekly_summary_settings: {
        Row: {
          enabled: boolean
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      toner_tracking_with_details: {
        Row: {
          asset_id: string | null
          business_unit_id: string | null
          business_unit_name: string | null
          calculated_yield: number | null
          created_at: string | null
          depletion_date: string | null
          final_counter: number | null
          id: string | null
          initial_counter: number | null
          installation_date: string | null
          notes: string | null
          printer_asset_id: string | null
          printer_brand: string | null
          printer_description: string | null
          printer_model: string | null
          purchase_date: string | null
          purchase_id: string | null
          purchase_invoice: string | null
          status: string | null
          supplier_name: string | null
          toner_brand: string | null
          toner_cost: number | null
          toner_description: string | null
          toner_model: string | null
          toner_serial: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "toner_tracking_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "v_endpoint_bu_coverage"
            referencedColumns: ["business_unit_id"]
          },
          {
            foreignKeyName: "toner_tracking_printer_asset_id_fkey"
            columns: ["printer_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toner_tracking_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      v_active_branch_policy: {
        Row: {
          account_id: string | null
          account_is_delinquent: boolean | null
          account_name: string | null
          branch_id: string | null
          branch_name: string | null
          color_hex: string | null
          contract_reference: string | null
          end_date: string | null
          icon_name: string | null
          is_expired: boolean | null
          policy_id: string | null
          policy_name: string | null
          policy_plan_id: string | null
          policy_tier: string | null
          priority_weight: number | null
          sla_resolution_hours: number | null
          sla_response_minutes: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["policy_status"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "branches_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_policies_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_policies_policy_plan_id_fkey"
            columns: ["policy_plan_id"]
            isOneToOne: false
            referencedRelation: "policy_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      v_endpoint_bu_coverage: {
        Row: {
          activos_registrados: number | null
          agentes_activos: number | null
          business_unit: string | null
          business_unit_id: string | null
          nunca_reportado: number | null
          reportan_ok: number | null
          sin_reporte: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_endpoint_compliance: {
        Row: {
          business_unit: string | null
          con_errores: number | null
          con_pendientes: number | null
          con_reinicio: number | null
          cumplen: number | null
          evaluables: number | null
          sin_datos: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_endpoint_ticket_stats: {
        Row: {
          endpoint_id: string | null
          hostname: string | null
          tickets_abiertos: number | null
          tickets_cerrados: number | null
          tickets_total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_endpoint_updates_age: {
        Row: {
          classification: string | null
          equipos: number | null
          fecha_referencia: string | null
          fuente_fecha: string | null
          kb: string | null
          severity: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_tickets_prioritized_queue: {
        Row: {
          account_financial_status:
            | Database["public"]["Enums"]["account_financial_status"]
            | null
          account_name: string | null
          assigned_to: string | null
          branch_id: string | null
          branch_name: string | null
          branch_timezone: string | null
          calculated_priority: string | null
          category_id: string | null
          client_id: string | null
          contact_email: string | null
          contact_id: string | null
          contact_name: string | null
          contact_phone: string | null
          contact_role: Database["public"]["Enums"]["contact_role"] | null
          created_at: string | null
          description: string | null
          id: string | null
          incident_severity: string | null
          manual_priority: Database["public"]["Enums"]["ticket_priority"] | null
          policy_color: string | null
          policy_icon: string | null
          policy_name: string | null
          policy_tier_snapshot: string | null
          policy_weight: number | null
          priority_sort: number | null
          requires_admin_clearance: boolean | null
          sla_due_at: string | null
          sla_overdue: boolean | null
          status: Database["public"]["Enums"]["ticket_status"] | null
          ticket_number: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      apply_suggested_keywords: {
        Args: { p_min_frecuencia?: number }
        Returns: {
          categoria_id: string
          categoria_nombre: string
          keywords_agregadas: number
          total_keywords: number
        }[]
      }
      log_audit_event: {
        Args: { p_event: Json }
        Returns: Json
      }
      obtener_auditoria_imap: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      update_audit_config: {
        Args: { p_changes: Json }
        Returns: Json
      }
      archive_old_audit_logs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      calculate_call_duration: {
        Args: { p_end_time: string; p_start_time: string }
        Returns: number
      }
      calculate_ticket_priority: {
        Args: { p_branch_id: string; p_incident_severity?: string }
        Returns: {
          account_is_delinquent: boolean
          account_name: string
          branch_name: string
          calculated_priority: string
          policy_color_hex: string
          policy_icon_name: string
          policy_is_expired: boolean
          policy_name: string
          policy_tier: string
          priority_weight: number
          requires_admin_clearance: boolean
          sla_due_at: string
        }[]
      }
      clean_ticket_text: { Args: { p_text: string }; Returns: string }
      compute_policy_status: {
        Args: {
          p_end_date: string
          p_start_date: string
          p_status: Database["public"]["Enums"]["policy_status"]
        }
        Returns: Database["public"]["Enums"]["policy_status"]
      }
      create_contact_on_the_fly: {
        Args: {
          p_account_id?: string
          p_all_branches_access?: boolean
          p_branch_id?: string
          p_email?: string
          p_full_name: string
          p_new_account_name?: string
          p_new_branch_name?: string
          p_notes?: string
          p_phone?: string
          p_role?: string
        }
        Returns: {
          account_id: string
          branch_id: string
          contact_id: string
        }[]
      }
      create_phone_ticket: {
        Args: {
          p_activities_performed?: string
          p_asset_id?: string
          p_assigned_to?: string
          p_attention_type?: string
          p_branch_id: string
          p_call_date?: string
          p_call_duration_minutes?: number
          p_call_end_time?: string
          p_call_start_time?: string
          p_category_id?: string | null
          p_contact_id: string
          p_description: string
          p_diagnosis?: string
          p_incident_severity?: string
          p_notes?: string
          p_receiver_technician_id?: string
          p_result?: string
          p_solution_applied?: string
          p_title: string
        }
        Returns: {
          attention_id: string
          calculated_priority: string
          channel: string
          status: string
          ticket_id: string
          ticket_number: string
        }[]
      }
      expire_overdue_policies: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      generar_folio_acuerdo: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_factura_confirmation_token: {
        Args: { factura_id: string }
        Returns: string
      }
      generate_transfer_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_ai_playground_branch_ticket_metrics: {
        Args: { p_dias?: number; p_unidad_negocio_id?: string }
        Returns: Json
      }
      get_ai_playground_recurring_incidents: {
        Args: { p_dias?: number; p_min_ocurrencias?: number }
        Returns: Json
      }
      get_ai_playground_technician_workload: {
        Args: { p_dias?: number; p_tecnico_id?: string }
        Returns: Json
      }
      get_ai_playground_ticket_history: {
        Args: {
          p_incluir_comentarios?: boolean
          p_ticket_id?: string
          p_ticket_number?: string
        }
        Returns: Json
      }
      get_ai_playground_ticket_metrics: {
        Args: { p_dias?: number; p_estado?: string; p_prioridad?: string }
        Returns: Json
      }
      get_ai_playground_ticket_summary: {
        Args: { p_dias?: number; p_estado?: string }
        Returns: Json
      }
      get_ai_playground_ticket_trends: {
        Args: { p_dias?: number; p_estado?: string; p_granularidad?: string }
        Returns: Json
      }
      get_category_accuracy: {
        Args: Record<PropertyKey, never>
        Returns: {
          categoria_id: string
          categoria_nombre: string
          correcciones: number
          precision_pct: number
          total_tickets: number
        }[]
      }
      get_contact_accessible_branches: {
        Args: { p_contact_id: string }
        Returns: {
          account_id: string
          account_is_delinquent: boolean
          account_name: string
          branch_id: string
          branch_name: string
          is_expired: boolean
          policy_color_hex: string
          policy_icon_name: string
          policy_name: string
          policy_priority_weight: number
          policy_sla_response_minutes: number
          policy_status: string
          policy_tier: string
        }[]
      }
      get_suggested_keywords_for_category: {
        Args: { p_categoria_id: string }
        Returns: {
          frecuencia: number
          palabra: string
        }[]
      }
      insert_invoice_file_metadata:
        | {
            Args: {
              p_file_name: string
              p_file_path: string
              p_file_size: number
              p_file_type: string
              p_purchase_id: string
            }
            Returns: {
              file_name: string
              file_path: string
              file_size: number
              file_type: string
              id: string
              purchase_id: string
              uploaded_at: string
            }[]
          }
        | {
            Args: {
              p_external_url?: string
              p_file_name: string
              p_file_path: string
              p_file_size: number
              p_file_type: string
              p_purchase_id: string
              p_storage_backend?: string
            }
            Returns: {
              external_url: string
              file_name: string
              file_path: string
              file_size: number
              file_type: string
              id: string
              purchase_id: string
              storage_backend: string
              uploaded_at: string
            }[]
          }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_user: { Args: { user_id: string }; Returns: boolean }
      is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_owner_user: { Args: { user_id: string }; Returns: boolean }
      is_technician_or_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      log_ticket_history: {
        Args: {
          p_accion: string
          p_actor_nombre?: string
          p_actor_tipo?: string
          p_campo?: string
          p_comment_id?: string
          p_detalle?: string
          p_metadata?: Json
          p_ticket_id: string
          p_valor_anterior?: string
          p_valor_nuevo?: string
        }
        Returns: string
      }
      next_ticket_number: { Args: Record<PropertyKey, never>; Returns: string }
      obtener_config_proveedores_ia: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      portal_analytics_summary: { Args: { p_days?: number }; Returns: Json }
      portal_article_view: {
        Args: { p_article_id: string }
        Returns: undefined
      }
      portal_can_view_article: {
        Args: { p_article_id: string }
        Returns: boolean
      }
      portal_can_view_attachment_path: {
        Args: { p_name: string }
        Returns: boolean
      }
      portal_can_view_ticket: {
        Args: { p_ticket_id: string }
        Returns: boolean
      }
      portal_client_id: { Args: Record<PropertyKey, never>; Returns: string }
      portal_is_support_staff: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      portal_ticket_id_from_path: { Args: { p_name: string }; Returns: string }
      purge_old_audit_logs: {
        Args: { retention_days?: number }
        Returns: number
      }
      quiz_admin_results: { Args: { p_game_id: string }; Returns: Json }
      quiz_assert_active_game: {
        Args: { p_for_clients: boolean; p_game_id: string }
        Returns: {
          access_code: string | null
          audience: string
          closes_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          enable_generic_link: boolean
          game_type: string
          id: string
          published_at: string | null
          randomize_questions: boolean
          show_leaderboard: boolean
          status: string
          time_per_question: number
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "quiz_games"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      quiz_complete_attempt: {
        Args: { p_answers: Json; p_attempt_id: string }
        Returns: Json
      }
      quiz_finalize_attempt: {
        Args: { p_answers: Json; p_attempt_id: string }
        Returns: Json
      }
      quiz_get_playable: { Args: { p_game_id: string }; Returns: Json }
      quiz_leaderboard: { Args: { p_game_id: string }; Returns: Json }
      quiz_public_leaderboard: { Args: { p_game_id: string }; Returns: Json }
      quiz_questions_payload: { Args: { p_game_id: string }; Returns: Json }
      quiz_resolve_generic: { Args: { p_code: string }; Returns: Json }
      quiz_resolve_invitation: { Args: { p_token: string }; Returns: Json }
      quiz_start_attempt: { Args: { p_game_id: string }; Returns: string }
      quiz_submit_generic_attempt: {
        Args: {
          p_answers: Json
          p_code: string
          p_email: string
          p_name: string
        }
        Returns: Json
      }
      quiz_submit_invitation_attempt: {
        Args: { p_answers: Json; p_token: string }
        Returns: Json
      }
      run_retention_cleanup: { Args: Record<PropertyKey, never>; Returns: Json }
      search_knowledge_chunks: {
        Args: {
          filter_document_ids?: string[]
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          chunk_id: string
          contenido: string
          document_id: string
          documento_categoria_id: string
          documento_categoria_nombre: string
          documento_etiquetas: string[]
          documento_tipo: string
          documento_titulo: string
          orden: number
          similitud: number
        }[]
      }
      search_tickets_for_ai: {
        Args: { max_results?: number; search_query: string }
        Returns: {
          asignado_nombre: string
          categoria_nombre: string
          cerrado: boolean
          comentarios: string
          creado_por_nombre: string
          created_at: string
          descripcion: string
          estado: string
          prioridad: string
          ticket_id: string
          ticket_number: string
          titulo: string
        }[]
      }
      slow_requests_stats: {
        Args: { p_since?: string; p_source?: string }
        Returns: Json
      }
      ticket_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          abiertos: number
          cerrados: number
          nuevos: number
          total: number
        }[]
      }
      verify_cron_newsletter_secret: {
        Args: { candidate: string }
        Returns: boolean
      }
      verify_cron_subscriptions_secret: {
        Args: { candidate: string }
        Returns: boolean
      }
    }
    Enums: {
      account_financial_status: "active" | "delinquent" | "suspended"
      activity_report_status: "borrador" | "enviado"
      approval_decision: "APROBADA" | "RECHAZADA"
      approval_role: "ORIGEN" | "DESTINO" | "SUPER_ADMIN"
      branch_operational_status: "implementation" | "production" | "inactive"
      checklist_item_status:
        | "completado"
        | "no_aplica"
        | "pendiente"
        | "con_observaciones"
      contact_role: "operator" | "manager" | "corporate" | "billing_approver"
      maintenance_status:
        | "pendiente"
        | "en_progreso"
        | "completado"
        | "cancelado"
      newsletter_recipient_status: "pending" | "sent" | "failed" | "bounced"
      newsletter_status: "draft" | "scheduled" | "sending" | "sent"
      policy_status: "active" | "expired" | "pending_renewal"
      subscription_adjunto_tipo:
        | "contrato"
        | "factura"
        | "comprobante"
        | "documento"
      subscription_canal: "email" | "slack"
      subscription_estado:
        | "activa"
        | "proxima_vencer"
        | "pendiente_renovacion"
        | "vencida"
        | "suspendida"
        | "cancelada"
      subscription_evento:
        | "suscripcion_creada"
        | "proxima_vencer"
        | "vencida"
        | "renovacion_confirmada"
        | "pago_registrado"
        | "pago_pendiente"
        | "pago_vencido"
        | "cancelada"
        | "cambio_proveedor"
        | "cambio_importe"
        | "error_notificacion"
      subscription_notif_estado:
        | "pendiente"
        | "enviado"
        | "fallido"
        | "reintentando"
        | "cancelado"
      subscription_pago_status:
        | "pendiente"
        | "realizado"
        | "vencido"
        | "cancelado"
      subscription_periodicidad:
        | "mensual"
        | "bimestral"
        | "trimestral"
        | "semestral"
        | "anual"
        | "bienal"
        | "personalizada"
      ticket_channel: "email" | "manual" | "phone"
      ticket_priority: "baja" | "media" | "alta" | "critica"
      ticket_status:
        | "sin_asignar"
        | "nuevo"
        | "abierto"
        | "pendiente"
        | "cerrado"
      transfer_status:
        | "SOLICITADA"
        | "PENDIENTE_APROBACION"
        | "APROBADA"
        | "RECHAZADA"
        | "EN_TRANSITO"
        | "COMPLETADA"
        | "CANCELADA"
        | "ESCALADA"
      transfer_type:
        | "URGENCIA_OPERATIVA"
        | "REUBICACION_PLANEADA"
        | "BAJA_Y_REMPLAZO"
        | "PRESTAMO_TEMPORAL"
        | "REESTRUCTURACION"
        | "OTRO"
      urgency_level: "NORMAL" | "ALTA" | "CRITICA"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_financial_status: ["active", "delinquent", "suspended"],
      activity_report_status: ["borrador", "enviado"],
      approval_decision: ["APROBADA", "RECHAZADA"],
      approval_role: ["ORIGEN", "DESTINO", "SUPER_ADMIN"],
      branch_operational_status: ["implementation", "production", "inactive"],
      checklist_item_status: [
        "completado",
        "no_aplica",
        "pendiente",
        "con_observaciones",
      ],
      contact_role: ["operator", "manager", "corporate", "billing_approver"],
      maintenance_status: [
        "pendiente",
        "en_progreso",
        "completado",
        "cancelado",
      ],
      newsletter_recipient_status: ["pending", "sent", "failed", "bounced"],
      newsletter_status: ["draft", "scheduled", "sending", "sent"],
      policy_status: ["active", "expired", "pending_renewal"],
      subscription_adjunto_tipo: [
        "contrato",
        "factura",
        "comprobante",
        "documento",
      ],
      subscription_canal: ["email", "slack"],
      subscription_estado: [
        "activa",
        "proxima_vencer",
        "pendiente_renovacion",
        "vencida",
        "suspendida",
        "cancelada",
      ],
      subscription_evento: [
        "suscripcion_creada",
        "proxima_vencer",
        "vencida",
        "renovacion_confirmada",
        "pago_registrado",
        "pago_pendiente",
        "pago_vencido",
        "cancelada",
        "cambio_proveedor",
        "cambio_importe",
        "error_notificacion",
      ],
      subscription_notif_estado: [
        "pendiente",
        "enviado",
        "fallido",
        "reintentando",
        "cancelado",
      ],
      subscription_pago_status: [
        "pendiente",
        "realizado",
        "vencido",
        "cancelado",
      ],
      subscription_periodicidad: [
        "mensual",
        "bimestral",
        "trimestral",
        "semestral",
        "anual",
        "bienal",
        "personalizada",
      ],
      ticket_channel: ["email", "manual", "phone"],
      ticket_priority: ["baja", "media", "alta", "critica"],
      ticket_status: [
        "sin_asignar",
        "nuevo",
        "abierto",
        "pendiente",
        "cerrado",
      ],
      transfer_status: [
        "SOLICITADA",
        "PENDIENTE_APROBACION",
        "APROBADA",
        "RECHAZADA",
        "EN_TRANSITO",
        "COMPLETADA",
        "CANCELADA",
        "ESCALADA",
      ],
      transfer_type: [
        "URGENCIA_OPERATIVA",
        "REUBICACION_PLANEADA",
        "BAJA_Y_REMPLAZO",
        "PRESTAMO_TEMPORAL",
        "REESTRUCTURACION",
        "OTRO",
      ],
      urgency_level: ["NORMAL", "ALTA", "CRITICA"],
    },
  },
} as const
