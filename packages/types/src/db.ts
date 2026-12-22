export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          athlete_id: string
          average_heartrate: number | null
          decoupling: number | null
          elapsed_time: number | null
          feel: number | null
          icu_atl: number | null
          icu_average_watts: number | null
          icu_ctl: number | null
          icu_distance: number | null
          icu_efficiency_factor: number | null
          icu_ftp: number | null
          icu_intensity: number | null
          icu_joules: number | null
          icu_joules_above_ftp: number | null
          icu_max_wbal_depletion: number | null
          icu_rolling_cp: number | null
          icu_rolling_w_prime: number | null
          icu_rpe: number | null
          icu_training_load: number | null
          icu_variability_index: number | null
          icu_weight: number | null
          icu_weighted_avg_watts: number | null
          id: string
          max_heartrate: number | null
          moving_time: number | null
          paired_event_id: string | null
          race: boolean | null
          raw: NonNullable<Json>
          source: string | null
          start_date_local: string
          synced_at: string
          total_elevation_gain: number | null
          trainer: boolean | null
          trimp: number | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          average_heartrate?: never
          decoupling?: never
          elapsed_time?: never
          feel?: never
          icu_atl?: never
          icu_average_watts?: never
          icu_ctl?: never
          icu_distance?: never
          icu_efficiency_factor?: never
          icu_ftp?: never
          icu_intensity?: never
          icu_joules?: never
          icu_joules_above_ftp?: never
          icu_max_wbal_depletion?: never
          icu_rolling_cp?: never
          icu_rolling_w_prime?: never
          icu_rpe?: never
          icu_training_load?: never
          icu_variability_index?: never
          icu_weight?: never
          icu_weighted_avg_watts?: never
          id: string
          max_heartrate?: never
          moving_time?: never
          paired_event_id?: never
          race?: never
          raw: NonNullable<Json>
          source?: never
          start_date_local: string
          synced_at?: string
          total_elevation_gain?: never
          trainer?: never
          trimp?: never
          type?: never
        }
        Update: {
          athlete_id?: string
          average_heartrate?: never
          decoupling?: never
          elapsed_time?: never
          feel?: never
          icu_atl?: never
          icu_average_watts?: never
          icu_ctl?: never
          icu_distance?: never
          icu_efficiency_factor?: never
          icu_ftp?: never
          icu_intensity?: never
          icu_joules?: never
          icu_joules_above_ftp?: never
          icu_max_wbal_depletion?: never
          icu_rolling_cp?: never
          icu_rolling_w_prime?: never
          icu_rpe?: never
          icu_training_load?: never
          icu_variability_index?: never
          icu_weight?: never
          icu_weighted_avg_watts?: never
          id?: string
          max_heartrate?: never
          moving_time?: never
          paired_event_id?: never
          race?: never
          raw?: NonNullable<Json>
          source?: never
          start_date_local?: string
          synced_at?: string
          total_elevation_gain?: never
          trainer?: never
          trimp?: never
          type?: never
        }
        Relationships: [
          {
            foreignKeyName: 'activities_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'activities_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      activity_intervals: {
        Row: {
          activity_id: string
          average_cadence: number | null
          average_heartrate: number | null
          average_watts: number | null
          average_watts_kg: number | null
          decoupling: number | null
          group_id: string | null
          intensity: number | null
          interval_id: number
          label: string | null
          max_watts: number | null
          moving_time: number | null
          raw: NonNullable<Json>
          training_load: number | null
          type: string | null
          wbal_end: number | null
          wbal_start: number | null
          weighted_average_watts: number | null
          zone: number | null
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          average_cadence?: never
          average_heartrate?: never
          average_watts?: never
          average_watts_kg?: never
          decoupling?: never
          group_id?: never
          intensity?: never
          interval_id: number
          label?: never
          max_watts?: never
          moving_time?: never
          raw: NonNullable<Json>
          training_load?: never
          type?: never
          wbal_end?: never
          wbal_start?: never
          weighted_average_watts?: never
          zone?: never
        }
        Update: {
          activity_id?: string
          average_cadence?: never
          average_heartrate?: never
          average_watts?: never
          average_watts_kg?: never
          decoupling?: never
          group_id?: never
          intensity?: never
          interval_id?: number
          label?: never
          max_watts?: never
          moving_time?: never
          raw?: NonNullable<Json>
          training_load?: never
          type?: never
          wbal_end?: never
          wbal_start?: never
          weighted_average_watts?: never
          zone?: never
        }
        Relationships: [
          {
            foreignKeyName: 'activity_intervals_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: false
            referencedRelation: 'activities'
            referencedColumns: ['id']
          },
        ]
      }
      activity_power_curves: {
        Row: {
          activity_id: string
          athlete_id: string
          raw: NonNullable<Json>
          secs: number[]
          start_date_local: string
          synced_at: string
          watts: number[]
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          athlete_id: string
          raw?: NonNullable<Json>
          secs: number[]
          start_date_local: string
          synced_at?: string
          watts: number[]
        }
        Update: {
          activity_id?: string
          athlete_id?: string
          raw?: NonNullable<Json>
          secs?: number[]
          start_date_local?: string
          synced_at?: string
          watts?: number[]
        }
        Relationships: [
          {
            foreignKeyName: 'activity_power_curves_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'activity_power_curves_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      anthropometrics: {
        Row: {
          athlete_id: string
          body_fat_pct: number | null
          created_at: string
          date: string
          entered_by: string | null
          height_cm: number | null
          notes: string | null
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          body_fat_pct?: number | null
          created_at?: string
          date: string
          entered_by?: string | null
          height_cm?: number | null
          notes?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          athlete_id?: string
          body_fat_pct?: number | null
          created_at?: string
          date?: string
          entered_by?: string | null
          height_cm?: number | null
          notes?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'anthropometrics_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'anthropometrics_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          label: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          label: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          label?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      athletes: {
        Row: {
          active: boolean
          id: string
          name: string
          raw: NonNullable<Json>
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id: string
          name: string
          raw?: NonNullable<Json>
          synced_at?: string
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          raw?: NonNullable<Json>
          synced_at?: string
        }
        Relationships: []
      }
      benchmark_points: {
        Row: {
          anchor_ratings: number[] | null
          anchor_values: number[] | null
          attribute: Database['public']['Enums']['rating_attribute']
          citation: string
          mean: number | null
          method: Database['public']['Enums']['benchmark_method']
          sd: number | null
          set_id: string
          status: Database['public']['Enums']['evidence_status']
          unit: string
        }
        ComputedFields: never
        Insert: {
          anchor_ratings?: number[] | null
          anchor_values?: number[] | null
          attribute: Database['public']['Enums']['rating_attribute']
          citation: string
          mean?: number | null
          method: Database['public']['Enums']['benchmark_method']
          sd?: number | null
          set_id: string
          status: Database['public']['Enums']['evidence_status']
          unit: string
        }
        Update: {
          anchor_ratings?: number[] | null
          anchor_values?: number[] | null
          attribute?: Database['public']['Enums']['rating_attribute']
          citation?: string
          mean?: number | null
          method?: Database['public']['Enums']['benchmark_method']
          sd?: number | null
          set_id?: string
          status?: Database['public']['Enums']['evidence_status']
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: 'benchmark_points_set_id_fkey'
            columns: ['set_id']
            isOneToOne: false
            referencedRelation: 'benchmark_sets'
            referencedColumns: ['id']
          },
        ]
      }
      benchmark_sets: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id: string
          is_active?: boolean
          name: string
          version: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          version?: number
        }
        Relationships: []
      }
      ca_weights: {
        Row: {
          attribute: Database['public']['Enums']['rating_attribute']
          flat_index: boolean
          rider_type: Database['public']['Enums']['rider_type']
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          attribute: Database['public']['Enums']['rating_attribute']
          flat_index?: boolean
          rider_type: Database['public']['Enums']['rider_type']
          updated_at?: string
          weight: number
        }
        Update: {
          attribute?: Database['public']['Enums']['rating_attribute']
          flat_index?: boolean
          rider_type?: Database['public']['Enums']['rider_type']
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      consents: {
        Row: {
          athlete_id: string
          created_at: string
          granted_at: string
          id: string
          notes: string | null
          policy_version: string
          recorded_by: string | null
          scope: Database['public']['Enums']['consent_scope']
          withdrawn_at: string | null
          withdrawn_by: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          granted_at?: string
          id?: string
          notes?: string | null
          policy_version: string
          recorded_by?: string | null
          scope: Database['public']['Enums']['consent_scope']
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Update: {
          athlete_id?: string
          created_at?: string
          granted_at?: string
          id?: string
          notes?: string | null
          policy_version?: string
          recorded_by?: string | null
          scope?: Database['public']['Enums']['consent_scope']
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'consents_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'consents_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      cycle_data: {
        Row: {
          athlete_id: string
          date: string
          phase: string | null
          phase_predicted: string | null
          raw: NonNullable<Json>
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          date: string
          phase?: never
          phase_predicted?: never
          raw: NonNullable<Json>
          synced_at?: string
        }
        Update: {
          athlete_id?: string
          date?: string
          phase?: never
          phase_predicted?: never
          raw?: NonNullable<Json>
          synced_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'cycle_data_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cycle_data_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      durability_efforts: {
        Row: {
          activity_id: string
          computed_at: string
          duration_s: number
          kj_kg_bucket: number
          watts: number
          wkg: number | null
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          computed_at?: string
          duration_s: number
          kj_kg_bucket: number
          watts: number
          wkg?: number | null
        }
        Update: {
          activity_id?: string
          computed_at?: string
          duration_s?: number
          kj_kg_bucket?: number
          watts?: number
          wkg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'durability_efforts_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: false
            referencedRelation: 'activities'
            referencedColumns: ['id']
          },
        ]
      }
      edit_history: {
        Row: {
          athlete_id: string
          changed_at: string
          changed_by: string | null
          id: number
          new_row: Json | null
          old_row: Json | null
          operation: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_row?: Json | null
          old_row?: Json | null
          operation: string
          table_name: string
        }
        Update: {
          athlete_id?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_row?: Json | null
          old_row?: Json | null
          operation?: string
          table_name?: string
        }
        Relationships: []
      }
      event_changes: {
        Row: {
          action: Database['public']['Enums']['event_change_action']
          after: Json | null
          before: Json | null
          changed_at: string
          changed_by: string | null
          event_id: string
          id: number
          outcome: string | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          action: Database['public']['Enums']['event_change_action']
          after?: Json | null
          before?: Json | null
          changed_at?: string
          changed_by?: string | null
          event_id: string
          id?: never
          outcome?: string | null
          sent_at?: string | null
        }
        Update: {
          action?: Database['public']['Enums']['event_change_action']
          after?: Json | null
          before?: Json | null
          changed_at?: string
          changed_by?: string | null
          event_id?: string
          id?: never
          outcome?: string | null
          sent_at?: string | null
        }
        Relationships: []
      }
      event_entries: {
        Row: {
          athlete_id: string
          comment: string | null
          created_at: string
          event_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          comment?: string | null
          created_at?: string
          event_id: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          comment?: string | null
          created_at?: string
          event_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'event_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'event_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
          {
            foreignKeyName: 'event_entries_event_id_fkey'
            columns: ['event_id']
            isOneToOne: false
            referencedRelation: 'events'
            referencedColumns: ['id']
          },
        ]
      }
      events: {
        Row: {
          country: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string
          hotel: string | null
          id: string
          kind: Database['public']['Enums']['event_kind']
          location: string | null
          mandatory: boolean
          on_website: boolean
          other_info: string | null
          proposed_by: string | null
          public_facts: string | null
          public_note: string | null
          public_slug: string | null
          public_type: string | null
          race_category: string | null
          schedule: string | null
          start_date: string
          status: Database['public']['Enums']['event_status']
          takes_sign_ups: boolean
          team_event: boolean
          title: string
          travel: string | null
          updated_at: string
          website: string | null
          event_key_details: Json | null
        }
        ComputedFields: 'event_key_details'
        Insert: {
          country?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date: string
          hotel?: string | null
          id?: string
          kind: Database['public']['Enums']['event_kind']
          location?: string | null
          mandatory?: boolean
          on_website?: boolean
          other_info?: string | null
          proposed_by?: string | null
          public_facts?: string | null
          public_note?: string | null
          public_slug?: string | null
          public_type?: string | null
          race_category?: string | null
          schedule?: string | null
          start_date: string
          status?: Database['public']['Enums']['event_status']
          takes_sign_ups?: boolean
          team_event?: boolean
          title: string
          travel?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string
          hotel?: string | null
          id?: string
          kind?: Database['public']['Enums']['event_kind']
          location?: string | null
          mandatory?: boolean
          on_website?: boolean
          other_info?: string | null
          proposed_by?: string | null
          public_facts?: string | null
          public_note?: string | null
          public_slug?: string | null
          public_type?: string | null
          race_category?: string | null
          schedule?: string | null
          start_date?: string
          status?: Database['public']['Enums']['event_status']
          takes_sign_ups?: boolean
          team_event?: boolean
          title?: string
          travel?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'events_proposed_by_fkey'
            columns: ['proposed_by']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'events_proposed_by_fkey'
            columns: ['proposed_by']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      forecasts: {
        Row: {
          athlete_id: string
          created_at: string
          horizon_date: string
          metric: string
          model: string
          p10: number | null
          p50: number
          p90: number | null
          plateau: boolean | null
          scenario: number
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          horizon_date: string
          metric: string
          model: string
          p10?: number | null
          p50: number
          p90?: number | null
          plateau?: boolean | null
          scenario?: number
        }
        Update: {
          athlete_id?: string
          created_at?: string
          horizon_date?: string
          metric?: string
          model?: string
          p10?: number | null
          p50?: number
          p90?: number | null
          plateau?: boolean | null
          scenario?: number
        }
        Relationships: [
          {
            foreignKeyName: 'forecasts_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'forecasts_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      kit_minimum_choices: {
        Row: {
          choice: Database['public']['Enums']['kit_minimum_choice']
          chosen_at: string
          product_id: string
          round_id: string
        }
        ComputedFields: never
        Insert: {
          choice: Database['public']['Enums']['kit_minimum_choice']
          chosen_at?: string
          product_id: string
          round_id: string
        }
        Update: {
          choice?: Database['public']['Enums']['kit_minimum_choice']
          chosen_at?: string
          product_id?: string
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'kit_minimum_choices_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'kit_products'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_minimum_choices_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'kit_rounds'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_minimum_choices_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'v_kit_rounds'
            referencedColumns: ['id']
          },
        ]
      }
      kit_order_lines: {
        Row: {
          cancelled: boolean
          id: string
          leg_cm: number
          order_id: string
          product_id: string
          quantity: number
          size: string
          team_kit: boolean
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          cancelled?: boolean
          id?: string
          leg_cm?: number
          order_id: string
          product_id: string
          quantity: number
          size: string
          team_kit: boolean
          unit_price_cents: number
        }
        Update: {
          cancelled?: boolean
          id?: string
          leg_cm?: number
          order_id?: string
          product_id?: string
          quantity?: number
          size?: string
          team_kit?: boolean
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: 'kit_order_lines_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'kit_orders'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_order_lines_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'v_kit_orders'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_order_lines_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'kit_products'
            referencedColumns: ['id']
          },
        ]
      }
      kit_orders: {
        Row: {
          id: string
          paid_amount_cents: number | null
          paid_at: string | null
          paid_by: string | null
          participant_id: string
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          paid_amount_cents?: number | null
          paid_at?: string | null
          paid_by?: string | null
          participant_id: string
          saved_at?: string
        }
        Update: {
          id?: string
          paid_amount_cents?: number | null
          paid_at?: string | null
          paid_by?: string | null
          participant_id?: string
          saved_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'kit_orders_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: true
            referencedRelation: 'kit_participants'
            referencedColumns: ['id']
          },
        ]
      }
      kit_participants: {
        Row: {
          athlete_id: string | null
          created_at: string
          id: string
          person_name: string | null
          round_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id?: string | null
          created_at?: string
          id?: string
          person_name?: string | null
          round_id: string
        }
        Update: {
          athlete_id?: string | null
          created_at?: string
          id?: string
          person_name?: string | null
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'kit_participants_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'kit_rounds'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'v_kit_rounds'
            referencedColumns: ['id']
          },
        ]
      }
      kit_payment_details: {
        Row: {
          account_holder: string
          iban: string
          round_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          iban: string
          round_id: string
          updated_at?: string
        }
        Update: {
          account_holder?: string
          iban?: string
          round_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'kit_payment_details_round_id_fkey'
            columns: ['round_id']
            isOneToOne: true
            referencedRelation: 'kit_rounds'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_payment_details_round_id_fkey'
            columns: ['round_id']
            isOneToOne: true
            referencedRelation: 'v_kit_rounds'
            referencedColumns: ['id']
          },
        ]
      }
      kit_products: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          leg_length_allowed: boolean
          min_pieces: number | null
          name: string
          price_cents: number
          product_url: string | null
          sizes: string[]
          sort_order: number
          team_kit: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          leg_length_allowed?: boolean
          min_pieces?: number | null
          name: string
          price_cents: number
          product_url?: string | null
          sizes: string[]
          sort_order?: number
          team_kit?: boolean
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          leg_length_allowed?: boolean
          min_pieces?: number | null
          name?: string
          price_cents?: number
          product_url?: string | null
          sizes?: string[]
          sort_order?: number
          team_kit?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      kit_rounds: {
        Row: {
          closes_at: string
          confirmed_at: string | null
          created_at: string
          id: string
          name: string
          ordered_at: string | null
          payment_code: string
          payment_days: number
          payment_due_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          name: string
          ordered_at?: string | null
          payment_code?: string
          payment_days?: number
          payment_due_on?: never
          updated_at?: string
        }
        Update: {
          closes_at?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          name?: string
          ordered_at?: string | null
          payment_code?: string
          payment_days?: number
          payment_due_on?: never
          updated_at?: string
        }
        Relationships: []
      }
      lab_tests: {
        Row: {
          at_w: number | null
          athlete_id: string
          body_fat_pct: number | null
          carbmax_g_h: number | null
          created_at: string
          entered_by: string | null
          fatmax_g_h: number | null
          fatmax_w: number | null
          height_cm: number | null
          hr_max: number | null
          id: string
          lactate_measured: boolean | null
          lt1_hr: number | null
          lt1_w: number | null
          lt2_hr: number | null
          lt2_w: number | null
          map_w: number | null
          method: Database['public']['Enums']['lab_test_method']
          notes: string | null
          test_date: string
          tester: string | null
          updated_at: string
          vlamax_mmol_l_s: number | null
          vo2max_l_min: number | null
          vo2max_ml_kg_min: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          at_w?: number | null
          athlete_id: string
          body_fat_pct?: number | null
          carbmax_g_h?: number | null
          created_at?: string
          entered_by?: string | null
          fatmax_g_h?: number | null
          fatmax_w?: number | null
          height_cm?: number | null
          hr_max?: number | null
          id?: string
          lactate_measured?: boolean | null
          lt1_hr?: number | null
          lt1_w?: number | null
          lt2_hr?: number | null
          lt2_w?: number | null
          map_w?: number | null
          method: Database['public']['Enums']['lab_test_method']
          notes?: string | null
          test_date: string
          tester?: string | null
          updated_at?: string
          vlamax_mmol_l_s?: number | null
          vo2max_l_min?: number | null
          vo2max_ml_kg_min?: number | null
          weight_kg?: number | null
        }
        Update: {
          at_w?: number | null
          athlete_id?: string
          body_fat_pct?: number | null
          carbmax_g_h?: number | null
          created_at?: string
          entered_by?: string | null
          fatmax_g_h?: number | null
          fatmax_w?: number | null
          height_cm?: number | null
          hr_max?: number | null
          id?: string
          lactate_measured?: boolean | null
          lt1_hr?: number | null
          lt1_w?: number | null
          lt2_hr?: number | null
          lt2_w?: number | null
          map_w?: number | null
          method?: Database['public']['Enums']['lab_test_method']
          notes?: string | null
          test_date?: string
          tester?: string | null
          updated_at?: string
          vlamax_mmol_l_s?: number | null
          vo2max_l_min?: number | null
          vo2max_ml_kg_min?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'lab_tests_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lab_tests_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      medical_markers: {
        Row: {
          athlete_id: string
          created_at: string
          entered_by: string | null
          id: string
          marker: string
          measured_on: string
          notes: string | null
          unit: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          entered_by?: string | null
          id?: string
          marker: string
          measured_on: string
          notes?: string | null
          unit: string
          updated_at?: string
          value: number
        }
        Update: {
          athlete_id?: string
          created_at?: string
          entered_by?: string | null
          id?: string
          marker?: string
          measured_on?: string
          notes?: string | null
          unit?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: 'medical_markers_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'medical_markers_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      model_priors: {
        Row: {
          citation: string
          key: string
          label: string
          model: string
          note: string | null
          status: Database['public']['Enums']['evidence_status']
          unit: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          citation: string
          key: string
          label: string
          model: string
          note?: string | null
          status: Database['public']['Enums']['evidence_status']
          unit?: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          citation?: string
          key?: string
          label?: string
          model?: string
          note?: string | null
          status?: Database['public']['Enums']['evidence_status']
          unit?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      model_priors_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: number
          key: string
          new_row: Json | null
          old_row: Json | null
          operation: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          key: string
          new_row?: Json | null
          old_row?: Json | null
          operation: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          key?: string
          new_row?: Json | null
          old_row?: Json | null
          operation?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          calendar_emails: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_emails?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          calendar_emails?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      planned_events: {
        Row: {
          athlete_id: string
          category: string | null
          icu_training_load: number | null
          id: string
          moving_time: number | null
          name: string | null
          raw: NonNullable<Json>
          start_date_local: string
          synced_at: string
          type: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          category?: never
          icu_training_load?: never
          id: string
          moving_time?: never
          name?: never
          raw: NonNullable<Json>
          start_date_local: string
          synced_at?: string
          type?: never
        }
        Update: {
          athlete_id?: string
          category?: never
          icu_training_load?: never
          id?: string
          moving_time?: never
          name?: never
          raw?: NonNullable<Json>
          start_date_local?: string
          synced_at?: string
          type?: never
        }
        Relationships: [
          {
            foreignKeyName: 'planned_events_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'planned_events_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      power_curves: {
        Row: {
          as_of: string
          athlete_id: string
          raw: NonNullable<Json>
          secs: number[]
          synced_at: string
          time_window: Database['public']['Enums']['power_curve_window']
          watts: number[]
          wkg: number[] | null
        }
        ComputedFields: never
        Insert: {
          as_of: string
          athlete_id: string
          raw?: NonNullable<Json>
          secs: number[]
          synced_at?: string
          time_window: Database['public']['Enums']['power_curve_window']
          watts: number[]
          wkg?: number[] | null
        }
        Update: {
          as_of?: string
          athlete_id?: string
          raw?: NonNullable<Json>
          secs?: number[]
          synced_at?: string
          time_window?: Database['public']['Enums']['power_curve_window']
          watts?: number[]
          wkg?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: 'power_curves_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'power_curves_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      power_test_detections: {
        Row: {
          activity_id: string
          athlete_id: string
          detected_at: string
          outcome: string
          power_test_id: string | null
          reason: string | null
          ride_date: string
          trigger: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          athlete_id: string
          detected_at?: string
          outcome: string
          power_test_id?: string | null
          reason?: string | null
          ride_date: string
          trigger: string
        }
        Update: {
          activity_id?: string
          athlete_id?: string
          detected_at?: string
          outcome?: string
          power_test_id?: string | null
          reason?: string | null
          ride_date?: string
          trigger?: string
        }
        Relationships: [
          {
            foreignKeyName: 'power_test_detections_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: true
            referencedRelation: 'activities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'power_test_detections_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'power_test_detections_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
          {
            foreignKeyName: 'power_test_detections_power_test_id_fkey'
            columns: ['power_test_id']
            isOneToOne: false
            referencedRelation: 'power_tests'
            referencedColumns: ['id']
          },
        ]
      }
      power_tests: {
        Row: {
          activity_id: string | null
          athlete_id: string
          created_at: string
          durations_s: number[]
          entered_by: string | null
          id: string
          method: Database['public']['Enums']['power_test_method']
          notes: string | null
          source: string
          test_date: string
          updated_at: string
          watts: number[]
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          athlete_id: string
          created_at?: string
          durations_s: number[]
          entered_by?: string | null
          id?: string
          method: Database['public']['Enums']['power_test_method']
          notes?: string | null
          source?: string
          test_date: string
          updated_at?: string
          watts: number[]
        }
        Update: {
          activity_id?: string | null
          athlete_id?: string
          created_at?: string
          durations_s?: number[]
          entered_by?: string | null
          id?: string
          method?: Database['public']['Enums']['power_test_method']
          notes?: string | null
          source?: string
          test_date?: string
          updated_at?: string
          watts?: number[]
        }
        Relationships: [
          {
            foreignKeyName: 'power_tests_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: false
            referencedRelation: 'activities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'power_tests_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'power_tests_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      rider_accounts: {
        Row: {
          athlete_id: string
          created_at: string
          created_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'rider_accounts_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_accounts_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      rider_ca_pa: {
        Row: {
          as_of: string
          athlete_id: string
          ca: number
          ca_12m_p50: number | null
          computed_at: string
          model_version: string
          pa_p10: number | null
          pa_p50: number | null
          pa_p90: number | null
          primary_type: Database['public']['Enums']['rider_type']
          seed: number | null
          set_id: string
          type_overridden: boolean
          type_probs: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          as_of: string
          athlete_id: string
          ca: number
          ca_12m_p50?: number | null
          computed_at?: string
          model_version: string
          pa_p10?: number | null
          pa_p50?: number | null
          pa_p90?: number | null
          primary_type: Database['public']['Enums']['rider_type']
          seed?: number | null
          set_id: string
          type_overridden?: boolean
          type_probs: NonNullable<Json>
        }
        Update: {
          as_of?: string
          athlete_id?: string
          ca?: number
          ca_12m_p50?: number | null
          computed_at?: string
          model_version?: string
          pa_p10?: number | null
          pa_p50?: number | null
          pa_p90?: number | null
          primary_type?: Database['public']['Enums']['rider_type']
          seed?: number | null
          set_id?: string
          type_overridden?: boolean
          type_probs?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: 'rider_ca_pa_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_ca_pa_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
          {
            foreignKeyName: 'rider_ca_pa_set_id_fkey'
            columns: ['set_id']
            isOneToOne: false
            referencedRelation: 'benchmark_sets'
            referencedColumns: ['id']
          },
        ]
      }
      rider_contact: {
        Row: {
          athlete_id: string
          avatar_path: string | null
          instagram: string | null
          location: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          avatar_path?: string | null
          instagram?: string | null
          location?: string | null
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          avatar_path?: string | null
          instagram?: string | null
          location?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'rider_contact_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_contact_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      rider_cp_estimates: {
        Row: {
          as_of: string
          athlete_id: string
          computed_at: string
          confidence: Database['public']['Enums']['cp_estimate_confidence'] | null
          cp_w: number | null
          efforts: NonNullable<Json>
          ftp_w: number | null
          model_version: string
          pmax_w: number | null
          reasons: string[]
          status: Database['public']['Enums']['cp_estimate_status']
          w_prime_j: number | null
          window_days: number
        }
        ComputedFields: never
        Insert: {
          as_of: string
          athlete_id: string
          computed_at?: string
          confidence?: Database['public']['Enums']['cp_estimate_confidence'] | null
          cp_w?: number | null
          efforts?: NonNullable<Json>
          ftp_w?: number | null
          model_version: string
          pmax_w?: number | null
          reasons?: string[]
          status: Database['public']['Enums']['cp_estimate_status']
          w_prime_j?: number | null
          window_days: number
        }
        Update: {
          as_of?: string
          athlete_id?: string
          computed_at?: string
          confidence?: Database['public']['Enums']['cp_estimate_confidence'] | null
          cp_w?: number | null
          efforts?: NonNullable<Json>
          ftp_w?: number | null
          model_version?: string
          pmax_w?: number | null
          reasons?: string[]
          status?: Database['public']['Enums']['cp_estimate_status']
          w_prime_j?: number | null
          window_days?: number
        }
        Relationships: [
          {
            foreignKeyName: 'rider_cp_estimates_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_cp_estimates_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      rider_profiles: {
        Row: {
          athlete_id: string
          background: string | null
          cohort: Database['public']['Enums']['rider_cohort']
          contract_end: string | null
          created_at: string
          data_source: Database['public']['Enums']['rider_data_source']
          date_of_birth: string | null
          hrv_source: string | null
          primary_type_override: Database['public']['Enums']['rider_type'] | null
          training_age_entered_on: string | null
          training_age_years: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          background?: string | null
          cohort?: Database['public']['Enums']['rider_cohort']
          contract_end?: string | null
          created_at?: string
          data_source?: Database['public']['Enums']['rider_data_source']
          date_of_birth?: string | null
          hrv_source?: string | null
          primary_type_override?: Database['public']['Enums']['rider_type'] | null
          training_age_entered_on?: string | null
          training_age_years?: number | null
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          background?: string | null
          cohort?: Database['public']['Enums']['rider_cohort']
          contract_end?: string | null
          created_at?: string
          data_source?: Database['public']['Enums']['rider_data_source']
          date_of_birth?: string | null
          hrv_source?: string | null
          primary_type_override?: Database['public']['Enums']['rider_type'] | null
          training_age_entered_on?: string | null
          training_age_years?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'rider_profiles_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_profiles_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: true
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      rider_ratings: {
        Row: {
          as_of: string
          athlete_id: string
          attribute: Database['public']['Enums']['rating_attribute']
          capacity_rating: number | null
          capacity_value: number | null
          computed_at: string
          confidence: Database['public']['Enums']['rating_confidence']
          curve_value: number | null
          flat_rating: number | null
          flat_wkg: number | null
          modelled: boolean
          rating: number
          set_id: string
          squad_rating: number | null
          value: number
          watts: number | null
          watts_squad_rating: number | null
        }
        ComputedFields: never
        Insert: {
          as_of: string
          athlete_id: string
          attribute: Database['public']['Enums']['rating_attribute']
          capacity_rating?: number | null
          capacity_value?: number | null
          computed_at?: string
          confidence: Database['public']['Enums']['rating_confidence']
          curve_value?: number | null
          flat_rating?: number | null
          flat_wkg?: number | null
          modelled?: boolean
          rating: number
          set_id: string
          squad_rating?: number | null
          value: number
          watts?: number | null
          watts_squad_rating?: number | null
        }
        Update: {
          as_of?: string
          athlete_id?: string
          attribute?: Database['public']['Enums']['rating_attribute']
          capacity_rating?: number | null
          capacity_value?: number | null
          computed_at?: string
          confidence?: Database['public']['Enums']['rating_confidence']
          curve_value?: number | null
          flat_rating?: number | null
          flat_wkg?: number | null
          modelled?: boolean
          rating?: number
          set_id?: string
          squad_rating?: number | null
          value?: number
          watts?: number | null
          watts_squad_rating?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'rider_ratings_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'rider_ratings_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
          {
            foreignKeyName: 'rider_ratings_set_id_fkey'
            columns: ['set_id']
            isOneToOne: false
            referencedRelation: 'benchmark_sets'
            referencedColumns: ['id']
          },
        ]
      }
      roster_entries: {
        Row: {
          athlete_id: string | null
          base: string | null
          created_at: string
          data_quality: Database['public']['Enums']['roster_data_quality'] | null
          id: string
          p1m_w: number | null
          p1m_wkg: number | null
          p20m_w: number | null
          p20m_wkg: number | null
          p5m_w: number | null
          p5m_wkg: number | null
          race_score: number | null
          rider_name: string
          scouting_notes: string | null
          season: number
          staff_notes: string | null
          team_score: number | null
          tier: Database['public']['Enums']['roster_tier']
          total_score: number | null
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          athlete_id?: string | null
          base?: string | null
          created_at?: string
          data_quality?: Database['public']['Enums']['roster_data_quality'] | null
          id?: string
          p1m_w?: number | null
          p1m_wkg?: number | null
          p20m_w?: number | null
          p20m_wkg?: number | null
          p5m_w?: number | null
          p5m_wkg?: number | null
          race_score?: number | null
          rider_name: string
          scouting_notes?: string | null
          season: number
          staff_notes?: string | null
          team_score?: number | null
          tier: Database['public']['Enums']['roster_tier']
          total_score?: never
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          athlete_id?: string | null
          base?: string | null
          created_at?: string
          data_quality?: Database['public']['Enums']['roster_data_quality'] | null
          id?: string
          p1m_w?: number | null
          p1m_wkg?: number | null
          p20m_w?: number | null
          p20m_wkg?: number | null
          p5m_w?: number | null
          p5m_wkg?: number | null
          race_score?: number | null
          rider_name?: string
          scouting_notes?: string | null
          season?: number
          staff_notes?: string | null
          team_score?: number | null
          tier?: Database['public']['Enums']['roster_tier']
          total_score?: never
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'roster_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'roster_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      saved_filters: {
        Row: {
          conditions: NonNullable<Json>
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conditions: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          conditions?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      saved_layouts: {
        Row: {
          created_at: string
          id: string
          layout: NonNullable<Json>
          name: string
          updated_at: string
          user_id: string
          view: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          layout: NonNullable<Json>
          name: string
          updated_at?: string
          user_id?: string
          view?: string
        }
        Update: {
          created_at?: string
          id?: string
          layout?: NonNullable<Json>
          name?: string
          updated_at?: string
          user_id?: string
          view?: string
        }
        Relationships: []
      }
      staff: {
        Row: {
          created_at: string
          display_name: string | null
          role: Database['public']['Enums']['staff_role']
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          role?: Database['public']['Enums']['staff_role']
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          role?: Database['public']['Enums']['staff_role']
          user_id?: string
        }
        Relationships: []
      }
      sync_runs: {
        Row: {
          api_calls: number | null
          athlete_ids: string[]
          counts: NonNullable<Json>
          error_count: number | null
          errors: NonNullable<Json>
          finished_at: string | null
          id: number
          job: string
          params: NonNullable<Json>
          rate_limit_remaining: number | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          api_calls?: number | null
          athlete_ids?: string[]
          counts?: NonNullable<Json>
          error_count?: never
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: never
          job?: string
          params?: NonNullable<Json>
          rate_limit_remaining?: number | null
          started_at?: string
          status?: string
        }
        Update: {
          api_calls?: number | null
          athlete_ids?: string[]
          counts?: NonNullable<Json>
          error_count?: never
          errors?: NonNullable<Json>
          finished_at?: string | null
          id?: never
          job?: string
          params?: NonNullable<Json>
          rate_limit_remaining?: number | null
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      wellness: {
        Row: {
          athlete_id: string
          atl: number | null
          avg_sleeping_hr: number | null
          ctl: number | null
          date: string
          fatigue: number | null
          hrv: number | null
          hrv_sdnn: number | null
          injury: number | null
          mood: number | null
          motivation: number | null
          ramp_rate: number | null
          raw: NonNullable<Json>
          readiness: number | null
          resting_hr: number | null
          sleep_quality: number | null
          sleep_score: number | null
          sleep_secs: number | null
          soreness: number | null
          spo2: number | null
          stress: number | null
          synced_at: string
          vo2max: number | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          atl?: never
          avg_sleeping_hr?: never
          ctl?: never
          date: string
          fatigue?: never
          hrv?: never
          hrv_sdnn?: never
          injury?: never
          mood?: never
          motivation?: never
          ramp_rate?: never
          raw: NonNullable<Json>
          readiness?: never
          resting_hr?: never
          sleep_quality?: never
          sleep_score?: never
          sleep_secs?: never
          soreness?: never
          spo2?: never
          stress?: never
          synced_at?: string
          vo2max?: never
          weight?: never
        }
        Update: {
          athlete_id?: string
          atl?: never
          avg_sleeping_hr?: never
          ctl?: never
          date?: string
          fatigue?: never
          hrv?: never
          hrv_sdnn?: never
          injury?: never
          mood?: never
          motivation?: never
          ramp_rate?: never
          raw?: NonNullable<Json>
          readiness?: never
          resting_hr?: never
          sleep_quality?: never
          sleep_score?: never
          sleep_secs?: never
          soreness?: never
          spo2?: never
          stress?: never
          synced_at?: string
          vo2max?: never
          weight?: never
        }
        Relationships: [
          {
            foreignKeyName: 'wellness_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wellness_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
    }
    Views: {
      v_body_mass: {
        Row: {
          athlete_id: string | null
          body_fat_pct: number | null
          date: string | null
          source: string | null
          source_id: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_cp_estimates: {
        Row: {
          as_of: string | null
          athlete_id: string | null
          computed_at: string | null
          confidence: Database['public']['Enums']['cp_estimate_confidence'] | null
          cp_w: number | null
          cp_wkg: number | null
          efforts: Json | null
          ftp_w: number | null
          ftp_wkg: number | null
          model_version: string | null
          pmax_w: number | null
          reasons: string[] | null
          status: Database['public']['Enums']['cp_estimate_status'] | null
          w_prime_j: number | null
          w_prime_jkg: number | null
          window_days: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_durability: {
        Row: {
          as_of: string | null
          athlete_id: string | null
          best_84d_w: number | null
          duration_s: number | null
          fresh_84d_w: number | null
          kj_kg_bucket: number | null
          retained_pct: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_eftp_weekly: {
        Row: {
          as_of: string | null
          athlete_id: string | null
          eftp_w: number | null
          eftp_wkg: number | null
          week_start: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_kit_orders: {
        Row: {
          amount_due_cents: number | null
          id: string
          paid_at: string | null
          participant_id: string
          payment_status: Database['public']['Enums']['kit_payment_status'] | null
          round_id: string
          saved_at: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'kit_orders_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: true
            referencedRelation: 'kit_participants'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'kit_rounds'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'v_kit_rounds'
            referencedColumns: ['id']
          },
        ]
      }
      v_kit_product_totals: {
        Row: {
          cancelled_pieces: number | null
          choice: Database['public']['Enums']['kit_minimum_choice'] | null
          extra_pieces: number | null
          pieces: number | null
          product_id: string
          round_id: string
          short_by: number | null
          team_pieces: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'kit_order_lines_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'kit_products'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'kit_rounds'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'kit_participants_round_id_fkey'
            columns: ['round_id']
            isOneToOne: false
            referencedRelation: 'v_kit_rounds'
            referencedColumns: ['id']
          },
        ]
      }
      v_kit_rounds: {
        Row: {
          closes_at: string
          created_at: string
          id: string
          name: string
          payment_code: string
          payment_days: number
          payment_due_on: string
          status: Database['public']['Enums']['kit_round_status'] | null
        }
        ComputedFields: never
        Insert: {
          closes_at?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          payment_code?: string | null
          payment_days?: number | null
          payment_due_on?: string | null
          status?: never
        }
        Update: {
          closes_at?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          payment_code?: string | null
          payment_days?: number | null
          payment_due_on?: string | null
          status?: never
        }
        Relationships: []
      }
      v_power_profile: {
        Row: {
          as_of: string | null
          athlete_id: string | null
          attribute: Database['public']['Enums']['rating_attribute'] | null
          best_14d_w: number | null
          best_14d_wkg: number | null
          best_42d_w: number | null
          best_42d_wkg: number | null
          best_84d_w: number | null
          best_84d_wkg: number | null
          best_season_w: number | null
          best_season_wkg: number | null
          capacity_w: number | null
          capacity_wkg: number | null
          confidence: Database['public']['Enums']['rating_confidence'] | null
          days_near_best_84d: number | null
          duration_s: number | null
          freshness_pct: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_power_tests: {
        Row: {
          activity_id: string | null
          athlete_id: string | null
          created_at: string | null
          durations_s: number[] | null
          id: string | null
          method: Database['public']['Enums']['power_test_method'] | null
          notes: string | null
          source: string | null
          test_date: string | null
          watts: number[] | null
          wkg: number[] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_roster: {
        Row: {
          athlete_id: string | null
          base: string | null
          data_quality: Database['public']['Enums']['roster_data_quality'] | null
          id: string
          p1m_w: number | null
          p1m_wkg: number | null
          p20m_w: number | null
          p20m_wkg: number | null
          p5m_w: number | null
          p5m_wkg: number | null
          race_score: number | null
          rider_name: string
          scouting_notes: string | null
          season: number
          staff_notes: string | null
          team_score: number | null
          tier: Database['public']['Enums']['roster_tier']
          total_score: number | null
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          athlete_id?: string | null
          base?: string | null
          data_quality?: Database['public']['Enums']['roster_data_quality'] | null
          id?: string | null
          p1m_w?: number | null
          p1m_wkg?: number | null
          p20m_w?: number | null
          p20m_wkg?: number | null
          p5m_w?: number | null
          p5m_wkg?: number | null
          race_score?: number | null
          rider_name?: string | null
          scouting_notes?: string | null
          season?: number | null
          staff_notes?: never
          team_score?: number | null
          tier?: Database['public']['Enums']['roster_tier'] | null
          total_score?: number | null
          updated_at?: string | null
          weight_kg?: never
        }
        Update: {
          athlete_id?: string | null
          base?: string | null
          data_quality?: Database['public']['Enums']['roster_data_quality'] | null
          id?: string | null
          p1m_w?: number | null
          p1m_wkg?: number | null
          p20m_w?: number | null
          p20m_wkg?: number | null
          p5m_w?: number | null
          p5m_wkg?: number | null
          race_score?: number | null
          rider_name?: string | null
          scouting_notes?: string | null
          season?: number | null
          staff_notes?: never
          team_score?: number | null
          tier?: Database['public']['Enums']['roster_tier'] | null
          total_score?: number | null
          updated_at?: string | null
          weight_kg?: never
        }
        Relationships: [
          {
            foreignKeyName: 'roster_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'athletes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'roster_entries_athlete_id_fkey'
            columns: ['athlete_id']
            isOneToOne: false
            referencedRelation: 'v_sync_health'
            referencedColumns: ['athlete_id']
          },
        ]
      }
      v_sync_health: {
        Row: {
          athlete_id: string
          last_success_at: string | null
          name: string
          stale: boolean | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_sync_last_run: {
        Row: {
          api_calls: number | null
          error_count: number | null
          errors: NonNullable<Json>
          finished_at: string | null
          id: number
          outcome: string | null
          started_at: string
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      assert_in_range: {
        Args: { hi: number; label: string; lo: number; val: number }
        Returns: boolean
      }
      assert_not_future: { Args: { label: string; val: string }; Returns: boolean }
      body_mass_as_of: {
        Args: { p_as_of: string }
        Returns: {
          athlete_id: string
          weight_kg: number
        }[]
      }
      calendar_email_recipients: {
        Args: Record<PropertyKey, never>
        Returns: {
          calendar_emails: boolean
          email: string
          is_rider: boolean
          user_id: string
        }[]
      }
      choose_kit_minimum: {
        Args: {
          p_choice: Database['public']['Enums']['kit_minimum_choice']
          p_product_id: string
          p_round_id: string
        }
        Returns: undefined
      }
      confirm_kit_round: { Args: { p_round_id: string }; Returns: undefined }
      current_athlete_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_kit_round_id: { Args: Record<PropertyKey, never>; Returns: string }
      drop_settled_kit_choices: { Args: { p_round_id: string }; Returns: undefined }
      durability_candidates: {
        Args: { p_after: string; p_limit: number }
        Returns: {
          activity_id: string
          athlete_id: string
          curve_secs: number[]
          curve_watts: number[]
          start_date_local: string
          weight_kg: number
        }[]
      }
      durability_profile: {
        Args: { p_as_of: string }
        Returns: {
          as_of: string
          athlete_id: string
          best_84d_w: number
          duration_s: number
          fresh_84d_w: number
          kj_kg_bucket: number
          retained_pct: number
        }[]
      }
      event_changes_ready: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: Database['public']['Enums']['event_change_action']
          after: Json | null
          before: Json | null
          changed_at: string
          changed_by: string | null
          event_id: string
          id: number
          outcome: string | null
          sent_at: string | null
        }[]
        SetofOptions: {
          from: '*'
          to: 'event_changes'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      event_key_details: {
        Args: {
          e: Omit<
            Database['public']['Tables']['events']['Row'],
            Database['public']['Tables']['events']['ComputedFields']
          >
        }
        Returns: Json
      }
      event_open_for_riders: { Args: { p_event_id: string }; Returns: boolean }
      event_proposers: {
        Args: Record<PropertyKey, never>
        Returns: {
          athlete_id: string
          event_id: string
          name: string
        }[]
      }
      event_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          athlete_id: string
          avatar_path: string
          comment: string
          created_at: string
          event_id: string
          name: string
          updated_at: string
        }[]
      }
      has_active_consent: {
        Args: { p_athlete_id: string; p_scope: Database['public']['Enums']['consent_scope'] }
        Returns: boolean
      }
      has_role: { Args: { required_role: string }; Returns: boolean }
      is_rider: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_strictly_increasing: { Args: { vals: number[] }; Returns: boolean }
      kit_amount_due_cents: { Args: { p_order_id: string }; Returns: number }
      kit_closed_message: { Args: { p_closes_at: string }; Returns: string }
      kit_coach_round: {
        Args: { p_round_id: string }
        Returns: Database['public']['Enums']['kit_round_status']
      }
      kit_participant_removable: { Args: { p_participant_id: string }; Returns: boolean }
      kit_participants_open: { Args: { p_round_id: string }; Returns: boolean }
      kit_payment_status_on: {
        Args: {
          p_amount_cents: number
          p_due_on: string
          p_paid: boolean
          p_status: Database['public']['Enums']['kit_round_status']
          p_today: string
        }
        Returns: Database['public']['Enums']['kit_payment_status']
      }
      kit_rider_owes: { Args: { p_round_id: string }; Returns: boolean }
      kit_round_status_at: {
        Args: { p_closes_at: string; p_confirmed_at: string; p_now: string; p_ordered_at: string }
        Returns: Database['public']['Enums']['kit_round_status']
      }
      mark_kit_round_ordered: { Args: { p_round_id: string }; Returns: undefined }
      my_rider_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          athlete_id: string
          avatar_path: string
          date_of_birth: string
          instagram: string
          location: string
          name: string
        }[]
      }
      power_profile: {
        Args: { p_as_of: string }
        Returns: {
          as_of: string
          athlete_id: string
          attribute: Database['public']['Enums']['rating_attribute']
          best_14d_w: number
          best_14d_wkg: number
          best_42d_w: number
          best_42d_wkg: number
          best_84d_w: number
          best_84d_wkg: number
          best_season_w: number
          best_season_wkg: number
          capacity_w: number
          capacity_wkg: number
          confidence: Database['public']['Enums']['rating_confidence']
          days_near_best_84d: number
          duration_s: number
          freshness_pct: number
        }[]
      }
      ride_power_points: {
        Args: { p_from: string; p_secs: number[]; p_to: string }
        Returns: {
          activity_id: string
          athlete_id: string
          duration_s: number
          maximal_wbal: boolean
          race: boolean
          ride_date: string
          trainer: boolean
          watts: number
        }[]
      }
      rider_access_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_created_at: string
          active: boolean
          athlete_id: string
          email: string
          last_sign_in_at: string
          name: string
          user_id: string
        }[]
      }
      save_kit_order: {
        Args: { p_extra?: Json; p_participant_id?: string; p_team: Json }
        Returns: {
          order_id: string
          paid_mark_cleared: boolean
        }[]
      }
      seed_model_reference: { Args: Record<PropertyKey, never>; Returns: undefined }
      set_kit_closing_time: {
        Args: { p_last_minute: string; p_round_id: string }
        Returns: undefined
      }
      set_kit_order_paid: { Args: { p_order_id: string; p_paid: boolean }; Returns: undefined }
      staff_cp_estimates: {
        Args: Record<PropertyKey, never>
        Returns: {
          as_of: string
          athlete_id: string
          computed_at: string
          confidence: Database['public']['Enums']['cp_estimate_confidence']
          cp_w: number
          cp_wkg: number
          efforts: Json
          ftp_w: number
          ftp_wkg: number
          model_version: string
          pmax_w: number
          reasons: string[]
          status: Database['public']['Enums']['cp_estimate_status']
          w_prime_j: number
          w_prime_jkg: number
          window_days: number
        }[]
      }
      staff_durability_profile: {
        Args: { p_as_of: string }
        Returns: {
          as_of: string
          athlete_id: string
          best_84d_w: number
          duration_s: number
          fresh_84d_w: number
          kj_kg_bucket: number
          retained_pct: number
        }[]
      }
      staff_eftp_weekly: {
        Args: Record<PropertyKey, never>
        Returns: {
          as_of: string
          athlete_id: string
          eftp_w: number
          eftp_wkg: number
          week_start: string
        }[]
      }
      staff_power_profile: {
        Args: { p_as_of: string }
        Returns: {
          as_of: string
          athlete_id: string
          attribute: Database['public']['Enums']['rating_attribute']
          best_14d_w: number
          best_14d_wkg: number
          best_42d_w: number
          best_42d_wkg: number
          best_84d_w: number
          best_84d_wkg: number
          best_season_w: number
          best_season_wkg: number
          capacity_w: number
          capacity_wkg: number
          confidence: Database['public']['Enums']['rating_confidence']
          days_near_best_84d: number
          duration_s: number
          freshness_pct: number
        }[]
      }
      staff_power_tests: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity_id: string
          athlete_id: string
          created_at: string
          durations_s: number[]
          id: string
          method: Database['public']['Enums']['power_test_method']
          notes: string
          source: string
          test_date: string
          watts: number[]
          wkg: number[]
        }[]
      }
      sync_kit_cancellations: { Args: { p_round_id: string }; Returns: undefined }
      sync_upsert_activity: { Args: { p_activity: Json; p_intervals: Json }; Returns: undefined }
      website_races: {
        Args: Record<PropertyKey, never>
        Returns: {
          country: string
          end_date: string
          facts: string
          kind: Database['public']['Enums']['event_kind']
          location: string
          note: string
          race_category: string
          slug: string
          start_date: string
          title: string
          type: string
          website: string
        }[]
      }
      write_kit_order: {
        Args: { p_extra?: Json; p_participant_id?: string; p_team: Json }
        Returns: string
      }
    }
    Enums: {
      benchmark_method: 'z_score' | 'anchors'
      consent_scope: 'cycle_data' | 'medical_markers' | 'recruitment_assessment'
      cp_estimate_confidence: 'high' | 'medium' | 'low'
      cp_estimate_status: 'ok' | 'needs_review' | 'fallback' | 'stale' | 'none'
      event_change_action: 'created' | 'updated' | 'deleted'
      event_kind: 'race' | 'training_camp' | 'meeting' | 'other'
      event_status: 'planned' | 'cancelled'
      evidence_status: 'source' | 'prior'
      kit_minimum_choice: 'order_anyway' | 'cancel_extra'
      kit_payment_status: 'nothing_to_pay' | 'not_final' | 'to_pay' | 'overdue' | 'paid'
      kit_round_status: 'open' | 'closed' | 'confirmed' | 'ordered'
      lab_test_method: 'inscyd_lab' | 'lab_step_test' | 'inscyd_ppd_field'
      power_curve_window: '42d' | '84d' | 'season'
      power_test_method: 'ftp_20min' | 'cp'
      rating_attribute: 'p5s' | 'p30s' | 'p1m' | 'p5m' | 'p20m' | 'p60m' | 'durability' | 'vo2max'
      rating_confidence: 'high' | 'low'
      rider_cohort: 'squad' | 'prospect' | 'alumni'
      rider_data_source: 'intervals' | 'manual_upload'
      rider_type: 'sprinter' | 'puncheur' | 'climber' | 'rouleur_tt' | 'all_rounder'
      roster_data_quality: 'modelled' | 'sub_maximal' | 'garmin_estimate'
      roster_tier: 'ambassador' | 'core' | 'development'
      staff_role: 'coach' | 'analyst' | 'medical' | 'viewer'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      benchmark_method: ['z_score', 'anchors'],
      consent_scope: ['cycle_data', 'medical_markers', 'recruitment_assessment'],
      cp_estimate_confidence: ['high', 'medium', 'low'],
      cp_estimate_status: ['ok', 'needs_review', 'fallback', 'stale', 'none'],
      event_change_action: ['created', 'updated', 'deleted'],
      event_kind: ['race', 'training_camp', 'meeting', 'other'],
      event_status: ['planned', 'cancelled'],
      evidence_status: ['source', 'prior'],
      kit_minimum_choice: ['order_anyway', 'cancel_extra'],
      kit_payment_status: ['nothing_to_pay', 'not_final', 'to_pay', 'overdue', 'paid'],
      kit_round_status: ['open', 'closed', 'confirmed', 'ordered'],
      lab_test_method: ['inscyd_lab', 'lab_step_test', 'inscyd_ppd_field'],
      power_curve_window: ['42d', '84d', 'season'],
      power_test_method: ['ftp_20min', 'cp'],
      rating_attribute: ['p5s', 'p30s', 'p1m', 'p5m', 'p20m', 'p60m', 'durability', 'vo2max'],
      rating_confidence: ['high', 'low'],
      rider_cohort: ['squad', 'prospect', 'alumni'],
      rider_data_source: ['intervals', 'manual_upload'],
      rider_type: ['sprinter', 'puncheur', 'climber', 'rouleur_tt', 'all_rounder'],
      roster_data_quality: ['modelled', 'sub_maximal', 'garmin_estimate'],
      roster_tier: ['ambassador', 'core', 'development'],
      staff_role: ['coach', 'analyst', 'medical', 'viewer'],
    },
  },
} as const
