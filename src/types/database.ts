// Database table types - Replace 'as any' usage with proper typing
// These types should match your Supabase database schema

export interface DatabaseTables {
  tickets: {
    Row: {
      id: string;
      ticket_number: string;
      title: string;
      description: string | null;
      description_html: string | null;
      status: string;
      priority: string;
      category_id: string | null;
      client_id: string | null;
      assigned_to: string | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
      closed_at: string | null;
      merged_into: string | null;
      merged_at: string | null;
    };
    Insert: {
      id?: string;
      ticket_number?: string;
      title: string;
      description?: string | null;
      description_html?: string | null;
      status?: string;
      priority?: string;
      category_id?: string | null;
      client_id?: string | null;
      assigned_to?: string | null;
      created_by?: string | null;
      created_at?: string;
      updated_at?: string;
      closed_at?: string | null;
      merged_into?: string | null;
      merged_at?: string | null;
    };
    Update: {
      id?: string;
      ticket_number?: string;
      title?: string;
      description?: string | null;
      description_html?: string | null;
      status?: string;
      priority?: string;
      category_id?: string | null;
      client_id?: string | null;
      assigned_to?: string | null;
      created_by?: string | null;
      created_at?: string;
      updated_at?: string;
      closed_at?: string | null;
      merged_into?: string | null;
      merged_at?: string | null;
    };
  };

  ticket_comments: {
    Row: {
      id: string;
      ticket_id: string;
      user_id: string | null;
      comment: string;
      is_internal: boolean;
      created_at: string;
      updated_at: string;
      metadata?: Record<string, unknown> | null;
    };
    Insert: {
      id?: string;
      ticket_id: string;
      user_id: string | null;
      comment: string;
      is_internal?: boolean;
      created_at?: string;
      updated_at?: string;
      metadata?: Record<string, unknown> | null;
    };
    Update: {
      id?: string;
      ticket_id?: string;
      user_id?: string | null;
      comment?: string;
      is_internal?: boolean;
      created_at?: string;
      updated_at?: string;
      metadata?: Record<string, unknown> | null;
    };
  };

  ticket_attachments: {
    Row: {
      id: string;
      ticket_id: string;
      file_path: string;
      file_name: string;
      file_type: string;
      file_size: number;
      uploaded_at: string;
    };
    Insert: {
      id?: string;
      ticket_id: string;
      file_path: string;
      file_name: string;
      file_type: string;
      file_size: number;
      uploaded_at?: string;
    };
    Update: {
      id?: string;
      ticket_id?: string;
      file_path?: string;
      file_name?: string;
      file_type?: string;
      file_size?: number;
      uploaded_at?: string;
    };
  };

  helpdesk_clients: {
    Row: {
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      business_unit_id: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      full_name: string;
      email: string;
      phone?: string | null;
      business_unit_id?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      full_name?: string;
      email?: string;
      phone?: string | null;
      business_unit_id?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  profiles: {
    Row: {
      id: string;
      full_name: string | null;
      username: string;
      role: string;
      avatar_url: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id: string;
      full_name?: string | null;
      username: string;
      role?: string;
      avatar_url?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      full_name?: string | null;
      username?: string;
      role?: string;
      avatar_url?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  newsletters: {
    Row: {
      id: string;
      title: string;
      content: string;
      content_html: string | null;
      status: string;
      category: string | null;
      target_audience: string[];
      created_by: string;
      scheduled_for: string | null;
      sent_at: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      title: string;
      content: string;
      content_html?: string | null;
      status?: string;
      category?: string | null;
      target_audience?: string[];
      created_by: string;
      scheduled_for?: string | null;
      sent_at?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      title?: string;
      content?: string;
      content_html?: string | null;
      status?: string;
      category?: string | null;
      target_audience?: string[];
      created_by?: string;
      scheduled_for?: string | null;
      sent_at?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  ticket_categories: {
    Row: {
      id: string;
      name: string;
      color: string;
      description: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      color: string;
      description?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      color?: string;
      description?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  newsletter_recipients: {
    Row: {
      id: string;
      newsletter_id: string;
      client_id: string;
      email: string;
      status: string;
      sent_at: string | null;
      opened_at: string | null;
      clicked_at: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      newsletter_id: string;
      client_id: string;
      email: string;
      status?: string;
      sent_at?: string | null;
      opened_at?: string | null;
      clicked_at?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      newsletter_id?: string;
      client_id?: string;
      email?: string;
      status?: string;
      sent_at?: string | null;
      opened_at?: string | null;
      clicked_at?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  purchases: {
    Row: {
      id: string;
      date: string;
      invoice: string;
      supplier_id: string;
      total_sin_iva: number;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      date: string;
      invoice: string;
      supplier_id: string;
      total_sin_iva: number;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      date?: string;
      invoice?: string;
      supplier_id?: string;
      total_sin_iva?: number;
      created_at?: string;
      updated_at?: string;
    };
  };

  assets: {
    Row: {
      id: string;
      purchase_id: string;
      description: string;
      brand: string;
      model: string;
      serial_number: string;
      equipment_type_id: string;
      business_unit_id: string;
      location_id: string | null;
      tiempo_garantia: number;
      status: string;
      rustdesk_installed: boolean | null;
      rustdesk_id: string | null;
      rustdesk_password: string | null;
      hostname: string | null;
      ip_address: string | null;
      operating_system: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      purchase_id: string;
      description: string;
      brand: string;
      model: string;
      serial_number: string;
      equipment_type_id: string;
      business_unit_id: string;
      location_id?: string | null;
      tiempo_garantia: number;
      status?: string;
      rustdesk_installed?: boolean | null;
      rustdesk_id?: string | null;
      rustdesk_password?: string | null;
      hostname?: string | null;
      ip_address?: string | null;
      operating_system?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      purchase_id?: string;
      description?: string;
      brand?: string;
      model?: string;
      serial_number?: string;
      equipment_type_id?: string;
      business_unit_id?: string;
      location_id?: string | null;
      tiempo_garantia?: number;
      status?: string;
      rustdesk_installed?: boolean | null;
      rustdesk_id?: string | null;
      rustdesk_password?: string | null;
      hostname?: string | null;
      ip_address?: string | null;
      operating_system?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  suppliers: {
    Row: {
      id: string;
      name: string;
      contact_email: string | null;
      contact_phone: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      contact_email?: string | null;
      contact_phone?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      contact_email?: string | null;
      contact_phone?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  business_units: {
    Row: {
      id: string;
      name: string;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      created_at?: string;
      updated_at?: string;
    };
  };

  locations: {
    Row: {
      id: string;
      name: string;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      created_at?: string;
      updated_at?: string;
    };
  };

  equipment_types: {
    Row: {
      id: string;
      name: string;
      category: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      category?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      category?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  // Tabla de estados de facturas
  factura_estados: {
    Row: {
      id: string;
      nombre: string;
      descripcion: string | null;
      es_inicial: boolean;
      es_final: boolean;
      orden: number;
      created_at: string;
    };
    Insert: {
      id?: string;
      nombre: string;
      descripcion?: string | null;
      es_inicial?: boolean;
      es_final?: boolean;
      orden?: number;
      created_at?: string;
    };
    Update: {
      id?: string;
      nombre?: string;
      descripcion?: string | null;
      es_inicial?: boolean;
      es_final?: boolean;
      orden?: number;
      created_at?: string;
    };
  };

  // Tabla principal de facturas
  facturas: {
    Row: {
      id: string;
      folio: string;
      purchase_id: string | null;
      proveedor: string;
      numero_factura: string;
      fecha_factura: string;
      tipo_compra: string;
      monto: number;
      archivo_pdf: string | null;
      archivo_xml: string | null;
      estado_actual_id: string | null;
      usuario_registro_id: string | null;
      usuario_valida_id: string | null;
      fecha_validacion: string | null;
      fecha_registro: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      folio?: string;
      purchase_id?: string | null;
      proveedor: string;
      numero_factura: string;
      fecha_factura: string;
      tipo_compra: string;
      monto: number;
      archivo_pdf?: string | null;
      archivo_xml?: string | null;
      estado_actual_id?: string | null;
      usuario_registro_id?: string | null;
    };
    Update: {
      id?: string;
      folio?: string;
      purchase_id?: string | null;
      proveedor?: string;
      numero_factura?: string;
      fecha_factura?: string;
      tipo_compra?: string;
      monto?: number;
      archivo_pdf?: string | null;
      archivo_xml?: string | null;
      estado_actual_id?: string | null;
      usuario_valida_id?: string | null;
      fecha_validacion?: string | null;
      updated_at?: string;
    };
  };

  // Historial de facturas
  factura_historial: {
    Row: {
      id: string;
      factura_id: string;
      estado_anterior_id: string | null;
      estado_nuevo_id: string | null;
      usuario_id: string | null;
      accion: string;
      comentario: string | null;
      timestamp: string;
    };
    Insert: {
      id?: string;
      factura_id: string;
      estado_anterior_id?: string | null;
      estado_nuevo_id?: string | null;
      usuario_id?: string | null;
      accion: string;
      comentario?: string | null;
      timestamp?: string;
    };
    Update: {
      id?: string;
      factura_id?: string;
      estado_anterior_id?: string | null;
      estado_nuevo_id?: string | null;
      usuario_id?: string | null;
      accion?: string;
      comentario?: string | null;
      timestamp?: string;
    };
  };

  // Entregas de facturas
  factura_entregas: {
    Row: {
      id: string;
      factura_id: string;
      usuario_entrega_id: string | null;
      usuario_recibe_id: string | null;
      fecha_entrega: string;
      tipo_entrega: string;
      observaciones: string | null;
    };
    Insert: {
      id?: string;
      factura_id: string;
      usuario_entrega_id?: string | null;
      usuario_recibe_id?: string | null;
      fecha_entrega?: string;
      tipo_entrega: string;
      observaciones?: string | null;
    };
    Update: {
      id?: string;
      factura_id?: string;
      usuario_entrega_id?: string | null;
      usuario_recibe_id?: string | null;
      fecha_entrega?: string;
      tipo_entrega?: string;
      observaciones?: string | null;
    };
  };

  meeting_series: {
    Row: {
      id: string;
      name: string;
      description: string | null;
      frequency: string | null;
      created_by: string;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      description?: string | null;
      frequency?: string | null;
      created_by: string;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      description?: string | null;
      frequency?: string | null;
      created_by?: string;
      created_at?: string;
      updated_at?: string;
    };
  };

  meeting_templates: {
    Row: {
      id: string;
      name: string;
      description: string | null;
      default_location: string | null;
      default_agenda: any;
      created_by: string;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      name: string;
      description?: string | null;
      default_location?: string | null;
      default_agenda?: any;
      created_by: string;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      name?: string;
      description?: string | null;
      default_location?: string | null;
      default_agenda?: any;
      created_by?: string;
      created_at?: string;
      updated_at?: string;
    };
  };

  meeting_minutes: {
    Row: {
      id: string;
      title: string;
      date: string;
      end_time: string | null;
      location: string | null;
      meeting_url: string | null;
      series_id: string | null;
      template_id: string | null;
      summary: string | null;
      decisions: string | null;
      notes: string | null;
      next_meeting_date: string | null;
      next_meeting_notes: string | null;
      status: string;
      meeting_type: string;
      meeting_scope: string;
      created_by: string;
      signed_by: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      title: string;
      date: string;
      end_time?: string | null;
      location?: string | null;
      meeting_url?: string | null;
      series_id?: string | null;
      template_id?: string | null;
      summary?: string | null;
      decisions?: string | null;
      notes?: string | null;
      next_meeting_date?: string | null;
      next_meeting_notes?: string | null;
      status?: string;
      meeting_type?: string;
      meeting_scope?: string;
      created_by: string;
      signed_by?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      title?: string;
      date?: string;
      end_time?: string | null;
      location?: string | null;
      meeting_url?: string | null;
      series_id?: string | null;
      template_id?: string | null;
      summary?: string | null;
      decisions?: string | null;
      notes?: string | null;
      next_meeting_date?: string | null;
      next_meeting_notes?: string | null;
      status?: string;
      meeting_type?: string;
      meeting_scope?: string;
      created_by?: string;
      signed_by?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  meeting_attendees: {
    Row: {
      id: string;
      meeting_id: string;
      user_id: string;
      role: string | null;
      status: string;
      created_at: string;
    };
    Insert: {
      id?: string;
      meeting_id: string;
      user_id: string;
      role?: string | null;
      status?: string;
      created_at?: string;
    };
    Update: {
      id?: string;
      meeting_id?: string;
      user_id?: string;
      role?: string | null;
      status?: string;
      created_at?: string;
    };
  };

  meeting_agenda_items: {
    Row: {
      id: string;
      meeting_id: string;
      title: string;
      description: string | null;
      sort_order: number;
      duration_minutes: number | null;
      created_at: string;
    };
    Insert: {
      id?: string;
      meeting_id: string;
      title: string;
      description?: string | null;
      sort_order?: number;
      duration_minutes?: number | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      meeting_id?: string;
      title?: string;
      description?: string | null;
      sort_order?: number;
      duration_minutes?: number | null;
      created_at?: string;
    };
  };

  meeting_action_items: {
    Row: {
      id: string;
      meeting_id: string;
      description: string;
      assigned_to: string | null;
      deadline: string | null;
      priority: string;
      status: string;
      completed_at: string | null;
      completed_by: string | null;
      acuerdo_id: string | null;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      meeting_id: string;
      description: string;
      assigned_to?: string | null;
      deadline?: string | null;
      priority?: string;
      status?: string;
      completed_at?: string | null;
      completed_by?: string | null;
      acuerdo_id?: string | null;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      meeting_id?: string;
      description?: string;
      assigned_to?: string | null;
      deadline?: string | null;
      priority?: string;
      status?: string;
      completed_at?: string | null;
      completed_by?: string | null;
      acuerdo_id?: string | null;
      created_at?: string;
      updated_at?: string;
    };
  };

  meeting_action_tickets: {
    Row: {
      id: string;
      action_item_id: string;
      ticket_id: string;
      created_at: string;
    };
    Insert: {
      id?: string;
      action_item_id: string;
      ticket_id: string;
      created_at?: string;
    };
    Update: {
      id?: string;
      action_item_id?: string;
      ticket_id?: string;
      created_at?: string;
    };
  };

  meeting_action_maintenance: {
    Row: {
      id: string;
      action_item_id: string;
      maintenance_id: string;
      created_at: string;
    };
    Insert: {
      id?: string;
      action_item_id: string;
      maintenance_id: string;
      created_at?: string;
    };
    Update: {
      id?: string;
      action_item_id?: string;
      maintenance_id?: string;
      created_at?: string;
    };
  };

  acuerdos: {
    Row: {
      id: string;
      folio: string;
      titulo: string;
      descripcion: string | null;
      responsable_principal: string | null;
      area: string | null;
      prioridad: string;
      origen: string;
      origen_id: string | null;
      estado: string;
      porcentaje_avance: number;
      fecha_creacion: string;
      fecha_compromiso: string | null;
      fecha_completado: string | null;
      observaciones: string | null;
      proyecto: string | null;
      unidad_negocio_id: string | null;
      created_by: string;
      created_at: string;
      updated_at: string;
    };
    Insert: {
      id?: string;
      folio?: string;
      titulo: string;
      descripcion?: string | null;
      responsable_principal?: string | null;
      area?: string | null;
      prioridad?: string;
      origen: string;
      origen_id?: string | null;
      estado?: string;
      porcentaje_avance?: number;
      fecha_creacion?: string;
      fecha_compromiso?: string | null;
      fecha_completado?: string | null;
      observaciones?: string | null;
      proyecto?: string | null;
      unidad_negocio_id?: string | null;
      created_by?: string;
      created_at?: string;
      updated_at?: string;
    };
    Update: {
      id?: string;
      folio?: string;
      titulo?: string;
      descripcion?: string | null;
      responsable_principal?: string | null;
      area?: string | null;
      prioridad?: string;
      origen?: string;
      origen_id?: string | null;
      estado?: string;
      porcentaje_avance?: number;
      fecha_compromiso?: string | null;
      fecha_completado?: string | null;
      observaciones?: string | null;
      proyecto?: string | null;
      unidad_negocio_id?: string | null;
      created_by?: string;
      created_at?: string;
      updated_at?: string;
    };
  };

  acuerdo_participantes: {
    Row: {
      id: string;
      acuerdo_id: string;
      user_id: string;
      rol: string | null;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      user_id: string;
      rol?: string | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      user_id?: string;
      rol?: string | null;
      created_at?: string;
    };
  };

  acuerdo_comentarios: {
    Row: {
      id: string;
      acuerdo_id: string;
      user_id: string;
      comentario: string;
      tipo: string;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      user_id: string;
      comentario: string;
      tipo?: string;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      user_id?: string;
      comentario?: string;
      tipo?: string;
      created_at?: string;
    };
  };

  acuerdo_adjuntos: {
    Row: {
      id: string;
      acuerdo_id: string;
      nombre_archivo: string;
      tipo_archivo: string;
      tamano_bytes: number | null;
      url: string;
      user_id: string | null;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      nombre_archivo: string;
      tipo_archivo: string;
      tamano_bytes?: number | null;
      url: string;
      user_id?: string | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      nombre_archivo?: string;
      tipo_archivo?: string;
      tamano_bytes?: number | null;
      url?: string;
      user_id?: string | null;
      created_at?: string;
    };
  };

  acuerdo_historial: {
    Row: {
      id: string;
      acuerdo_id: string;
      user_id: string | null;
      accion: string;
      descripcion: string | null;
      valor_anterior: string | null;
      valor_nuevo: string | null;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      user_id?: string | null;
      accion: string;
      descripcion?: string | null;
      valor_anterior?: string | null;
      valor_nuevo?: string | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      user_id?: string | null;
      accion?: string;
      descripcion?: string | null;
      valor_anterior?: string | null;
      valor_nuevo?: string | null;
      created_at?: string;
    };
  };

  acuerdo_relaciones: {
    Row: {
      id: string;
      acuerdo_id: string;
      entidad_tipo: string;
      entidad_id: string;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      entidad_tipo: string;
      entidad_id: string;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      entidad_tipo?: string;
      entidad_id?: string;
      created_at?: string;
    };
  };

  acuerdo_notificaciones: {
    Row: {
      id: string;
      acuerdo_id: string;
      tipo: string;
      user_id: string | null;
      enviado: boolean;
      fecha_envio: string | null;
      created_at: string;
    };
    Insert: {
      id?: string;
      acuerdo_id: string;
      tipo: string;
      user_id?: string | null;
      enviado?: boolean;
      fecha_envio?: string | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      acuerdo_id?: string;
      tipo?: string;
      user_id?: string | null;
      enviado?: boolean;
      fecha_envio?: string | null;
      created_at?: string;
    };
  };
}

// Type helpers for easier usage
export type Tables<T extends keyof DatabaseTables> = DatabaseTables[T]["Row"];
export type TablesInsert<T extends keyof DatabaseTables> = DatabaseTables[T]["Insert"];
export type TablesUpdate<T extends keyof DatabaseTables> = DatabaseTables[T]["Update"];

// Enums for status fields
export type TicketStatus = "nuevo" | "abierto" | "pendiente" | "cerrado" | "sin_asignar";
export type TicketPriority = "baja" | "media" | "alta" | "urgente";
export type NewsletterStatus = "borrador" | "programado" | "enviando" | "enviado" | "error";
export type AssetStatus = "Activo" | "Inactivo" | "En reparación" | "Dado de baja";
export type UserRole = "admin" | "read_only";
