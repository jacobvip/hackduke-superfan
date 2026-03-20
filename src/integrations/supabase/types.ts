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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      allowed_domains: {
        Row: {
          created_at: string | null
          domain: string
          id: string
        }
        Insert: {
          created_at?: string | null
          domain: string
          id?: string
        }
        Update: {
          created_at?: string | null
          domain?: string
          id?: string
        }
        Relationships: []
      }
      generation_jobs: {
        Row: {
          aspect_ratio: string
          catchphrases: Json
          created_at: string
          error_message: string | null
          finished_at: string | null
          id: string
          kie_task_ids: Json
          output_video_path: string | null
          output_video_url: string | null
          pipeline: string
          profile_id: string
          progress: number
          scene_evaluations: Json | null
          scene_prompts: Json | null
          scene_video_urls: Json
          school_id: string | null
          script_json: Json | null
          selected_image_path: string | null
          started_at: string | null
          status: string
          stitched_video_url: string | null
          story_id: string | null
          test_run_id: string | null
          topic: string | null
          traits: Json
          variables: Json | null
          worker_lease_until: string | null
        }
        Insert: {
          aspect_ratio?: string
          catchphrases?: Json
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          kie_task_ids?: Json
          output_video_path?: string | null
          output_video_url?: string | null
          pipeline?: string
          profile_id: string
          progress?: number
          scene_evaluations?: Json | null
          scene_prompts?: Json | null
          scene_video_urls?: Json
          school_id?: string | null
          script_json?: Json | null
          selected_image_path?: string | null
          started_at?: string | null
          status?: string
          stitched_video_url?: string | null
          story_id?: string | null
          test_run_id?: string | null
          topic?: string | null
          traits?: Json
          variables?: Json | null
          worker_lease_until?: string | null
        }
        Update: {
          aspect_ratio?: string
          catchphrases?: Json
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          kie_task_ids?: Json
          output_video_path?: string | null
          output_video_url?: string | null
          pipeline?: string
          profile_id?: string
          progress?: number
          scene_evaluations?: Json | null
          scene_prompts?: Json | null
          scene_video_urls?: Json
          school_id?: string | null
          script_json?: Json | null
          selected_image_path?: string | null
          started_at?: string | null
          status?: string
          stitched_video_url?: string | null
          story_id?: string | null
          test_run_id?: string | null
          topic?: string | null
          traits?: Json
          variables?: Json | null
          worker_lease_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_test_run"
            columns: ["test_run_id"]
            isOneToOne: false
            referencedRelation: "test_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generation_jobs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generation_jobs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generation_jobs_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_assets: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          setting: string
          storage_path: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          setting: string
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          setting?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_assets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          catchphrases: Json | null
          char_soul_md: string | null
          created_at: string
          deleted_at: string | null
          id: string
          initial_images: Json | null
          name: string
          personality_traits: Json | null
          preview_image_path: string | null
          scene_rules_md: string | null
          school_id: string | null
          slug: string | null
          variables_schema: Json | null
          workflow_md: string | null
        }
        Insert: {
          catchphrases?: Json | null
          char_soul_md?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          initial_images?: Json | null
          name: string
          personality_traits?: Json | null
          preview_image_path?: string | null
          scene_rules_md?: string | null
          school_id?: string | null
          slug?: string | null
          variables_schema?: Json | null
          workflow_md?: string | null
        }
        Update: {
          catchphrases?: Json | null
          char_soul_md?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          initial_images?: Json | null
          name?: string
          personality_traits?: Json | null
          preview_image_path?: string | null
          scene_rules_md?: string | null
          school_id?: string | null
          slug?: string | null
          variables_schema?: Json | null
          workflow_md?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          conference: string | null
          created_at: string
          id: string
          info_json: Json | null
          keywords: Json | null
          mascot: string | null
          name: string
          primary_color: string | null
          rivals: Json | null
          secondary_color: string | null
          subreddits: Json | null
        }
        Insert: {
          conference?: string | null
          created_at?: string
          id?: string
          info_json?: Json | null
          keywords?: Json | null
          mascot?: string | null
          name: string
          primary_color?: string | null
          rivals?: Json | null
          secondary_color?: string | null
          subreddits?: Json | null
        }
        Update: {
          conference?: string | null
          created_at?: string
          id?: string
          info_json?: Json | null
          keywords?: Json | null
          mascot?: string | null
          name?: string
          primary_color?: string | null
          rivals?: Json | null
          secondary_color?: string | null
          subreddits?: Json | null
        }
        Relationships: []
      }
      scrape_sources: {
        Row: {
          category: string
          created_at: string
          display_name: string | null
          enabled: boolean
          id: string
          last_scraped_at: string | null
          school_id: string | null
          scrape_interval_minutes: number
          sort: string
          subreddit: string
        }
        Insert: {
          category?: string
          created_at?: string
          display_name?: string | null
          enabled?: boolean
          id?: string
          last_scraped_at?: string | null
          school_id?: string | null
          scrape_interval_minutes?: number
          sort?: string
          subreddit: string
        }
        Update: {
          category?: string
          created_at?: string
          display_name?: string | null
          enabled?: boolean
          id?: string
          last_scraped_at?: string | null
          school_id?: string | null
          scrape_interval_minutes?: number
          sort?: string
          subreddit?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrape_sources_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_intel: {
        Row: {
          author: string | null
          body: string
          content_type: string
          depth: number
          embed_text: string | null
          embedding: string | null
          expires_at: string
          flair: string | null
          id: string
          mentions: Json | null
          num_comments: number | null
          parent_body: string | null
          parent_reddit_id: string | null
          permalink: string | null
          posted_at: string | null
          reddit_id: string
          score: number
          scraped_at: string
          sentiment: string | null
          source_id: string | null
          subreddit: string
          thread_id: string
          title: string | null
        }
        Insert: {
          author?: string | null
          body: string
          content_type: string
          depth?: number
          embed_text?: string | null
          embedding?: string | null
          expires_at?: string
          flair?: string | null
          id?: string
          mentions?: Json | null
          num_comments?: number | null
          parent_body?: string | null
          parent_reddit_id?: string | null
          permalink?: string | null
          posted_at?: string | null
          reddit_id: string
          score?: number
          scraped_at?: string
          sentiment?: string | null
          source_id?: string | null
          subreddit: string
          thread_id: string
          title?: string | null
        }
        Update: {
          author?: string | null
          body?: string
          content_type?: string
          depth?: number
          embed_text?: string | null
          embedding?: string | null
          expires_at?: string
          flair?: string | null
          id?: string
          mentions?: Json | null
          num_comments?: number | null
          parent_body?: string | null
          parent_reddit_id?: string | null
          permalink?: string | null
          posted_at?: string | null
          reddit_id?: string
          score?: number
          scraped_at?: string
          sentiment?: string | null
          source_id?: string | null
          subreddit?: string
          thread_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sports_intel_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "scrape_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          category: string | null
          created_at: string
          id: string
          profile_id: string | null
          raw: Json | null
          school_id: string | null
          score: number
          source: string | null
          title: string
          url: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          profile_id?: string | null
          raw?: Json | null
          school_id?: string | null
          score?: number
          source?: string | null
          title: string
          url?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          profile_id?: string | null
          raw?: Json | null
          school_id?: string | null
          score?: number
          source?: string | null
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stories_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      test_runs: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          job_ids: Json
          name: string
          scenario_ids: Json
          status: string
          summary: Json | null
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          job_ids?: Json
          name: string
          scenario_ids?: Json
          status?: string
          summary?: Json | null
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          job_ids?: Json
          name?: string
          scenario_ids?: Json
          status?: string
          summary?: Json | null
        }
        Relationships: []
      }
      test_scenarios: {
        Row: {
          created_at: string
          id: string
          name: string
          profile_id: string
          school_id: string | null
          story_body: string
          story_headline: string
          topic: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          profile_id: string
          school_id?: string | null
          story_body: string
          story_headline: string
          topic?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          profile_id?: string
          school_id?: string | null
          story_body?: string
          story_headline?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_scenarios_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_scenarios_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_expired_intel: { Args: never; Returns: number }
      match_sports_intel: {
        Args: {
          filter_subreddits?: string[]
          match_count?: number
          match_threshold?: number
          min_score?: number
          query_embedding: string
        }
        Returns: {
          body: string
          content_type: string
          depth: number
          id: string
          mentions: Json
          num_comments: number
          parent_body: string
          posted_at: string
          score: number
          sentiment: string
          similarity: number
          subreddit: string
          thread_id: string
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
