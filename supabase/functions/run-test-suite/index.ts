import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { scenario_ids, name } = await req.json();
    if (!scenario_ids?.length) throw new Error("scenario_ids is required (non-empty array)");
    if (!name) throw new Error("name is required");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, serviceKey);

    // 1. Fetch all scenarios
    console.log(`[run-test-suite] Fetching ${scenario_ids.length} scenarios`);
    const { data: scenarios, error: scenarioErr } = await supabase
      .from("test_scenarios")
      .select("*")
      .in("id", scenario_ids);
    if (scenarioErr) throw scenarioErr;
    if (!scenarios?.length) throw new Error("No scenarios found for the given IDs");

    // 2. Create test_runs record
    const { data: testRun, error: runErr } = await supabase
      .from("test_runs")
      .insert({
        name,
        status: "running",
        scenario_ids,
        job_ids: [],
      })
      .select()
      .single();
    if (runErr) throw runErr;

    console.log(`[run-test-suite] Created test run ${testRun.id} with ${scenarios.length} scenarios`);

    // 3. Process each scenario
    const jobIds: string[] = [];
    const errors: { scenario_id: string; error: string }[] = [];

    for (const scenario of scenarios) {
      try {
        console.log(`[run-test-suite] Processing scenario "${scenario.name}" (${scenario.id})`);

        // 3a. Create a story record from the scenario
        const { data: story, error: storyErr } = await supabase
          .from("stories")
          .insert({
            title: scenario.story_headline,
            profile_id: scenario.profile_id,
            school_id: scenario.school_id ?? null,
            source: "test_scenario",
            raw: { summary: scenario.story_body },
          })
          .select()
          .single();
        if (storyErr) throw new Error(`Failed to create story: ${storyErr.message}`);

        // 3b. Call create-script-plan to generate script and create draft job
        console.log(`[run-test-suite] Calling create-script-plan for scenario ${scenario.id}`);
        const scriptRes = await fetch(`${supabaseUrl}/functions/v1/create-script-plan`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            profile_id: scenario.profile_id,
            school_id: scenario.school_id ?? null,
            story_id: story.id,
            topic: scenario.topic ?? null,
          }),
        });

        if (!scriptRes.ok) {
          const errBody = await scriptRes.text();
          throw new Error(`create-script-plan failed (${scriptRes.status}): ${errBody}`);
        }

        const { job_id } = await scriptRes.json();
        if (!job_id) throw new Error("create-script-plan did not return a job_id");

        // Link job to this test run
        const { error: linkErr } = await supabase
          .from("generation_jobs")
          .update({ test_run_id: testRun.id })
          .eq("id", job_id);
        if (linkErr) {
          console.error(`[run-test-suite] Failed to link job ${job_id} to test run:`, linkErr);
        }

        // 3c. Call enqueue-generation to start the pipeline
        console.log(`[run-test-suite] Calling enqueue-generation for job ${job_id}`);
        const enqueueRes = await fetch(`${supabaseUrl}/functions/v1/enqueue-generation`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ job_id }),
        });

        if (!enqueueRes.ok) {
          const errBody = await enqueueRes.text();
          throw new Error(`enqueue-generation failed (${enqueueRes.status}): ${errBody}`);
        }

        jobIds.push(job_id);
        console.log(`[run-test-suite] Scenario "${scenario.name}" started as job ${job_id}`);
      } catch (scenarioError: unknown) {
        const msg = scenarioError instanceof Error ? scenarioError.message : String(scenarioError);
        console.error(`[run-test-suite] Scenario ${scenario.id} failed:`, msg);
        errors.push({ scenario_id: scenario.id, error: msg });
      }
    }

    // 4. Update test_run with all job IDs
    const { error: updateErr } = await supabase
      .from("test_runs")
      .update({ job_ids: jobIds })
      .eq("id", testRun.id);
    if (updateErr) {
      console.error(`[run-test-suite] Failed to update test run with job IDs:`, updateErr);
    }

    console.log(`[run-test-suite] Test run ${testRun.id} started: ${jobIds.length}/${scenarios.length} scenarios launched`);

    return new Response(
      JSON.stringify({
        test_run_id: testRun.id,
        job_ids: jobIds,
        scenarios_started: jobIds.length,
        scenarios_failed: errors.length,
        errors: errors.length > 0 ? errors : undefined,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[run-test-suite] Error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
