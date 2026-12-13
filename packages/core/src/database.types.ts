
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_events": {
                  Row: {
                    "action": string,"created_at": string,"detail": NonNullable<Json>,"id": number,"staff_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: never,"staff_id": number
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: never,"staff_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_events_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "company": string | null,"created_at": string,"default_address": string | null,"default_country": string | null,"default_district": string | null,"default_invoice_address": string | null,"default_invoice_company": string | null,"default_invoice_email": string | null,"default_invoice_tax_id": string | null,"default_postcode": string | null,"default_region": string | null,"discount_pct": number,"id": number,"name": string,"phone": string,"sale_id": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company"?: string | null,"created_at"?: string,"default_address"?: string | null,"default_country"?: string | null,"default_district"?: string | null,"default_invoice_address"?: string | null,"default_invoice_company"?: string | null,"default_invoice_email"?: string | null,"default_invoice_tax_id"?: string | null,"default_postcode"?: string | null,"default_region"?: string | null,"discount_pct"?: number,"id"?: never,"name": string,"phone": string,"sale_id"?: number | null
                  }
                  Update: {
                    "company"?: string | null,"created_at"?: string,"default_address"?: string | null,"default_country"?: string | null,"default_district"?: string | null,"default_invoice_address"?: string | null,"default_invoice_company"?: string | null,"default_invoice_email"?: string | null,"default_invoice_tax_id"?: string | null,"default_postcode"?: string | null,"default_region"?: string | null,"discount_pct"?: number,"id"?: never,"name"?: string,"phone"?: string,"sale_id"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"external_shipments": {
                  Row: {
                    "booked_at": string,"booked_by": number | null,"booking_photo_path": string,"carrier": Database["public"]['Enums']["ship_carrier"],"carrier_other": string | null,"fail_note": string | null,"fail_reason": Database["public"]['Enums']["ship_fail_reason"] | null,"fee": number,"id": number,"note": string | null,"order_id": number,"resolved_at": string | null,"resolved_by": number | null,"shipper_name": string | null,"shipper_phone": string | null,"status": Database["public"]['Enums']["ship_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_at"?: string,"booked_by"?: number | null,"booking_photo_path": string,"carrier": Database["public"]['Enums']["ship_carrier"],"carrier_other"?: string | null,"fail_note"?: string | null,"fail_reason"?: Database["public"]['Enums']["ship_fail_reason"] | null,"fee": number,"id"?: never,"note"?: string | null,"order_id": number,"resolved_at"?: string | null,"resolved_by"?: number | null,"shipper_name"?: string | null,"shipper_phone"?: string | null,"status"?: Database["public"]['Enums']["ship_status"]
                  }
                  Update: {
                    "booked_at"?: string,"booked_by"?: number | null,"booking_photo_path"?: string,"carrier"?: Database["public"]['Enums']["ship_carrier"],"carrier_other"?: string | null,"fail_note"?: string | null,"fail_reason"?: Database["public"]['Enums']["ship_fail_reason"] | null,"fee"?: number,"id"?: never,"note"?: string | null,"order_id"?: number,"resolved_at"?: string | null,"resolved_by"?: number | null,"shipper_name"?: string | null,"shipper_phone"?: string | null,"status"?: Database["public"]['Enums']["ship_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "external_shipments_booked_by_fkey"
      columns: ["booked_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "external_shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "external_shipments_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"factories": {
                  Row: {
                    "active": boolean,"address": string | null,"id": number,"name": string,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"id"?: never,"name": string,"phone"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"id"?: never,"name"?: string,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"factory_deliveries": {
                  Row: {
                    "created_at": string,"date": string,"delivered_by": number,"factory_id": number,"photo_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"delivered_by": number,"factory_id": number,"photo_path": string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"delivered_by"?: number,"factory_id"?: number,"photo_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "factory_deliveries_delivered_by_fkey"
      columns: ["delivered_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "factory_deliveries_factory_id_fkey"
      columns: ["factory_id"]
isOneToOne: false
      referencedRelation: "factories"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": number,"kg_per_unit": number,"line_total": number,"order_id": number,"pack_id": number,"pack_name": string,"pack_qty": number,"price_per_kg": number,"product_id": number,"qty_kg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"kg_per_unit": number,"line_total": number,"order_id": number,"pack_id": number,"pack_name": string,"pack_qty": number,"price_per_kg": number,"product_id": number,"qty_kg"?: never
                  }
                  Update: {
                    "id"?: never,"kg_per_unit"?: number,"line_total"?: number,"order_id"?: number,"pack_id"?: number,"pack_name"?: string,"pack_qty"?: number,"price_per_kg"?: number,"product_id"?: number,"qty_kg"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_pack_fkey"
      columns: ["pack_id","product_id"]
isOneToOne: false
      referencedRelation: "product_packs"
      referencedColumns: ["id","product_id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": string,"bl_no": string | null,"cancelled_at": string | null,"cancelled_by": Database["public"]['Enums']["order_creator"] | null,"cancelled_by_staff_id": number | null,"code": string,"company": string | null,"country": string,"created_at": string,"created_by": Database["public"]['Enums']["order_creator"],"created_by_staff_id": number | null,"customer_id": number,"delivered_at": string | null,"delivery_date": string,"delivery_photo_path": string | null,"departed_at": string | null,"discount_pct": number,"district": string,"driver_id": number | null,"fail_reason": string | null,"id": number,"invoice_address": string | null,"invoice_company": string | null,"invoice_email": string | null,"invoice_tax_id": string | null,"loading_port": string | null,"note": string | null,"paid_at": string | null,"paid_by": number | null,"payment_status": Database["public"]['Enums']["payment_status"],"phone": string,"postcode": string | null,"production_date": string,"region": string,"return_reason": string | null,"returned_by": number | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": number | null,"sale_id": number | null,"ship_booking_photo_path": string | null,"ship_carrier": string | null,"ship_charge": number,"ship_fee": number | null,"ship_note": string | null,"status": Database["public"]['Enums']["order_status"],"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"bl_no"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["order_creator"] | null,"cancelled_by_staff_id"?: number | null,"code"?: string,"company"?: string | null,"country": string,"created_at"?: string,"created_by": Database["public"]['Enums']["order_creator"],"created_by_staff_id"?: number | null,"customer_id": number,"delivered_at"?: string | null,"delivery_date": string,"delivery_photo_path"?: string | null,"departed_at"?: string | null,"discount_pct"?: number,"district": string,"driver_id"?: number | null,"fail_reason"?: string | null,"id"?: never,"invoice_address"?: string | null,"invoice_company"?: string | null,"invoice_email"?: string | null,"invoice_tax_id"?: string | null,"loading_port"?: string | null,"note"?: string | null,"paid_at"?: string | null,"paid_by"?: number | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"phone": string,"postcode"?: string | null,"production_date": string,"region": string,"return_reason"?: string | null,"returned_by"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: number | null,"sale_id"?: number | null,"ship_booking_photo_path"?: string | null,"ship_carrier"?: string | null,"ship_charge"?: number,"ship_fee"?: number | null,"ship_note"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"total": number
                  }
                  Update: {
                    "address"?: string,"bl_no"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["order_creator"] | null,"cancelled_by_staff_id"?: number | null,"code"?: string,"company"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: Database["public"]['Enums']["order_creator"],"created_by_staff_id"?: number | null,"customer_id"?: number,"delivered_at"?: string | null,"delivery_date"?: string,"delivery_photo_path"?: string | null,"departed_at"?: string | null,"discount_pct"?: number,"district"?: string,"driver_id"?: number | null,"fail_reason"?: string | null,"id"?: never,"invoice_address"?: string | null,"invoice_company"?: string | null,"invoice_email"?: string | null,"invoice_tax_id"?: string | null,"loading_port"?: string | null,"note"?: string | null,"paid_at"?: string | null,"paid_by"?: number | null,"payment_status"?: Database["public"]['Enums']["payment_status"],"phone"?: string,"postcode"?: string | null,"production_date"?: string,"region"?: string,"return_reason"?: string | null,"returned_by"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: number | null,"sale_id"?: number | null,"ship_booking_photo_path"?: string | null,"ship_carrier"?: string | null,"ship_charge"?: number,"ship_fee"?: number | null,"ship_note"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_cancelled_by_staff_id_fkey"
      columns: ["cancelled_by_staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_created_by_staff_id_fkey"
      columns: ["created_by_staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_returned_by_fkey"
      columns: ["returned_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"otp_sends": {
                  Row: {
                    "auth_user_id": string,"id": number,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id": string,"id"?: never,"sent_at"?: string
                  }
                  Update: {
                    "auth_user_id"?: string,"id"?: never,"sent_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payment_events": {
                  Row: {
                    "action": Database["public"]['Enums']["payment_action"],"amount": number,"created_at": string,"id": number,"note": string | null,"order_id": number,"staff_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["payment_action"],"amount": number,"created_at"?: string,"id"?: never,"note"?: string | null,"order_id": number,"staff_id": number
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["payment_action"],"amount"?: number,"created_at"?: string,"id"?: never,"note"?: string | null,"order_id"?: number,"staff_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_events_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"product_packs": {
                  Row: {
                    "active": boolean,"id": number,"image_url": string | null,"kg_per_unit": number,"name": string,"price_per_kg": number,"product_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: never,"image_url"?: string | null,"kg_per_unit": number,"name": string,"price_per_kg": number,"product_id": number
                  }
                  Update: {
                    "active"?: boolean,"id"?: never,"image_url"?: string | null,"kg_per_unit"?: number,"name"?: string,"price_per_kg"?: number,"product_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_packs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"production_days": {
                  Row: {
                    "closed_at": string | null,"date": string,"status": Database["public"]['Enums']["day_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"date": string,"status"?: Database["public"]['Enums']["day_status"]
                  }
                  Update: {
                    "closed_at"?: string | null,"date"?: string,"status"?: Database["public"]['Enums']["day_status"]
                  }
                  Relationships: [
                    
                  ]
                },"production_jobs": {
                  Row: {
                    "created_at": string,"date": string,"factory_id": number,"id": number,"product_id": number,"qty_kg": number,"received_kg": number | null,"status": Database["public"]['Enums']["job_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"factory_id": number,"id"?: never,"product_id": number,"qty_kg": number,"received_kg"?: number | null,"status"?: Database["public"]['Enums']["job_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"factory_id"?: number,"id"?: never,"product_id"?: number,"qty_kg"?: number,"received_kg"?: number | null,"status"?: Database["public"]['Enums']["job_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "production_jobs_date_fkey"
      columns: ["date"]
isOneToOne: false
      referencedRelation: "production_days"
      referencedColumns: ["date"]
    },{
      foreignKeyName: "production_jobs_factory_id_fkey"
      columns: ["factory_id"]
isOneToOne: false
      referencedRelation: "factories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_jobs_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active": boolean,"description": string | null,"factory_id": number,"id": number,"image_url": string | null,"name": string,"reject_reason": string | null,"status": Database["public"]['Enums']["product_status"],"submitted_by": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"description"?: string | null,"factory_id": number,"id"?: never,"image_url"?: string | null,"name": string,"reject_reason"?: string | null,"status"?: Database["public"]['Enums']["product_status"],"submitted_by"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"description"?: string | null,"factory_id"?: number,"id"?: never,"image_url"?: string | null,"name"?: string,"reject_reason"?: string | null,"status"?: Database["public"]['Enums']["product_status"],"submitted_by"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_factory_id_fkey"
      columns: ["factory_id"]
isOneToOne: false
      referencedRelation: "factories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_invoices": {
                  Row: {
                    "amount": number | null,"content_type": string,"created_at": string,"factory_id": number | null,"file_path": string,"id": number,"invoice_date": string,"kind": Database["public"]['Enums']["purchase_invoice_kind"],"note": string | null,"production_date": string | null,"supplier_name": string | null,"uploaded_by": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"content_type": string,"created_at"?: string,"factory_id"?: number | null,"file_path": string,"id"?: never,"invoice_date"?: string,"kind": Database["public"]['Enums']["purchase_invoice_kind"],"note"?: string | null,"production_date"?: string | null,"supplier_name"?: string | null,"uploaded_by": number
                  }
                  Update: {
                    "amount"?: number | null,"content_type"?: string,"created_at"?: string,"factory_id"?: number | null,"file_path"?: string,"id"?: never,"invoice_date"?: string,"kind"?: Database["public"]['Enums']["purchase_invoice_kind"],"note"?: string | null,"production_date"?: string | null,"supplier_name"?: string | null,"uploaded_by"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_invoices_factory_id_fkey"
      columns: ["factory_id"]
isOneToOne: false
      referencedRelation: "factories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoices_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "cutoff_time": string,"id": boolean,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cutoff_time"?: string,"id"?: boolean,"timezone"?: string
                  }
                  Update: {
                    "cutoff_time"?: string,"id"?: boolean,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff": {
                  Row: {
                    "active": boolean,"auth_user_id": string,"commission_pct": number | null,"factory_id": number | null,"id": number,"name": string,"phone": string | null,"ref_code": string | null,"role": Database["public"]['Enums']["staff_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"auth_user_id": string,"commission_pct"?: number | null,"factory_id"?: number | null,"id"?: never,"name": string,"phone"?: string | null,"ref_code"?: string | null,"role": Database["public"]['Enums']["staff_role"]
                  }
                  Update: {
                    "active"?: boolean,"auth_user_id"?: string,"commission_pct"?: number | null,"factory_id"?: number | null,"id"?: never,"name"?: string,"phone"?: string | null,"ref_code"?: string | null,"role"?: Database["public"]['Enums']["staff_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_factory_id_fkey"
      columns: ["factory_id"]
isOneToOne: false
      referencedRelation: "factories"
      referencedColumns: ["id"]
    }
                  ]
                },"status_transitions": {
                  Row: {
                    "from_status": string,"machine": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "from_status": string,"machine": string,"to_status": string
                  }
                  Update: {
                    "from_status"?: string,"machine"?: string,"to_status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"zalo_tokens": {
                  Row: {
                    "access_token": string,"expires_at": string,"id": number,"refresh_token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token": string,"expires_at": string,"id"?: number,"refresh_token": string,"updated_at"?: string
                  }
                  Update: {
                    "access_token"?: string,"expires_at"?: string,"id"?: number,"refresh_token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "advance_factory_jobs":
{ Args: { "p_date": string,"p_factory_id": number,"p_from": Database["public"]['Enums']["job_status"],"p_to": Database["public"]['Enums']["job_status"] }; Returns: number
                           },
"auth_phone":
{ Args: { "p": string }; Returns: string
                           },
"book_external_shipment":
{ Args: { "p_carrier": Database["public"]['Enums']["ship_carrier"],"p_carrier_label": string,"p_carrier_other"?: string,"p_fee": number,"p_note"?: string,"p_order_id": number,"p_photo_path": string,"p_shipper_name"?: string,"p_shipper_phone"?: string,"p_staff_id": number }; Returns: number
                           },
"check_ship_access":
{ Args: { "p_order_id": number,"p_staff_id": number }; Returns: undefined
                           },
"claim_otp_send":
{ Args: { "p_limit": number,"p_user": string }; Returns: boolean
                           },
"close_production_day":
{ Args: { "p_date": string }; Returns: undefined
                           },
"commission_report":
{ Args: { "p_month": string }; Returns: {
              "commission": number,"commission_pct": number,"delivered_count": number,"delivered_total": number,"name": string,"ref_code": string,"sale_id": number
            }[]
                           },
"complete_production_runs":
{ Args: { "p_date": string,"p_factory_ids": (number)[] }; Returns: number
                           },
"daily_overview":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "cancelled": number,"day": string,"delivered": number,"kg": number,"orders": number,"paid": number,"revenue": number,"unpaid": number
            }[]
                           },
"finish_external_shipment":
{ Args: { "p_fail_note"?: string,"p_fail_reason"?: Database["public"]['Enums']["ship_fail_reason"],"p_fail_text"?: string,"p_order_id": number,"p_outcome": Database["public"]['Enums']["ship_status"],"p_photo_path"?: string,"p_staff_id": number }; Returns: undefined
                           },
"mark_factory_delivered":
{ Args: { "p_date": string,"p_factory_id": number,"p_photo_path": string,"p_staff_id": number }; Returns: number
                           },
"next_ref_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"place_order":
{ Args: { "p_address": string,"p_claim_sale_id"?: number,"p_company"?: string,"p_country": string,"p_created_by": Database["public"]['Enums']["order_creator"],"p_created_by_staff_id"?: number,"p_delivery_date"?: string,"p_district": string,"p_invoice_address"?: string,"p_invoice_company"?: string,"p_invoice_email"?: string,"p_invoice_tax_id"?: string,"p_items": Json,"p_name": string,"p_note": string,"p_phone": string,"p_postcode"?: string,"p_production_date": string,"p_region": string,"p_ship_charge"?: number }; Returns: Json
                           },
"receive_factories":
{ Args: { "p_date": string,"p_factory_ids": (number)[] }; Returns: number
                           },
"recompute_order_total":
{ Args: { "p_order_id": number }; Returns: undefined
                           },
"reopen_production_day":
{ Args: { "p_date": string,"p_staff_id": number }; Returns: number
                           },
"set_payment":
{ Args: { "p_note": string,"p_order_ids": (number)[],"p_paid": boolean,"p_staff_id": number }; Returns: number
                           }
          }
          Enums: {
            "day_status": "open"|"closed","job_status": "sent"|"producing"|"shipping"|"received"|"completed","order_creator": "customer"|"sale"|"manager","order_status": "pending_review"|"placed"|"in_production"|"ready"|"assigned"|"out_for_delivery"|"delivered"|"failed"|"cancelled","payment_action": "paid"|"unpaid","payment_status": "unpaid"|"paid","product_status": "pending"|"approved"|"rejected","purchase_invoice_kind": "invoice"|"bang_ke_02","ship_carrier": "xanh_sm"|"ahamove"|"grab"|"lalamove"|"other","ship_fail_reason": "customer_refused"|"address_not_found"|"other","ship_status": "booked"|"delivered"|"failed","staff_role": "admin"|"manager"|"sale"|"factory"|"driver"|"accountant"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "day_status": ["open", "closed"],"job_status": ["sent", "producing", "shipping", "received", "completed"],"order_creator": ["customer", "sale", "manager"],"order_status": ["pending_review", "placed", "in_production", "ready", "assigned", "out_for_delivery", "delivered", "failed", "cancelled"],"payment_action": ["paid", "unpaid"],"payment_status": ["unpaid", "paid"],"product_status": ["pending", "approved", "rejected"],"purchase_invoice_kind": ["invoice", "bang_ke_02"],"ship_carrier": ["xanh_sm", "ahamove", "grab", "lalamove", "other"],"ship_fail_reason": ["customer_refused", "address_not_found", "other"],"ship_status": ["booked", "delivered", "failed"],"staff_role": ["admin", "manager", "sale", "factory", "driver", "accountant"]
          }
        }
} as const
