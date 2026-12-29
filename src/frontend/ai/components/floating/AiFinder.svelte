<script lang="ts">
    import { fly } from "svelte/transition"
    import type { FinderState } from "../../../../types/ai/Ai"
    import T from "../../../components/helpers/T.svelte"
    import MaterialButton from "../../../components/inputs/MaterialButton.svelte"
    import { outLocked } from "../../../stores"
    import { AiManager } from "../../manager/AiManager"
    import AiRing from "./AiRing.svelte"

    export let finder: FinderState
</script>

<!-- verses matching a description, chosen by clicking or with the number keys -->
<div class="finder" transition:fly={{ y: 30, duration: 150 }}>
    <AiRing borderRadius="12px" borderWidth="2px" opacity={0.95}>
        <div class="content">
            <div class="header">
                <p><T id="ai.looking_for" /></p>
                <MaterialButton icon="close" title="ai.none_of_these [0]" style="padding: 6px;" on:click={() => AiManager.closeFinder()} />
            </div>

            {#each finder.results as result, i (result.reference)}
                <MaterialButton class="found" disabled={$outLocked} style="width: 100%;justify-content: start;padding: 8px 12px;gap: 12px;text-align: start;font-weight: normal;" on:click={() => AiManager.chooseFound(i)}>
                    <kbd>{i + 1}</kbd>
                    <span class="verse">
                        <b>{result.reference}</b>
                        <span class="text">{result.text}</span>
                    </span>
                </MaterialButton>
            {/each}
        </div>
    </AiRing>
</div>

<style>
    .finder {
        position: fixed;
        right: 45px;
        bottom: 120px;
        width: min(480px, 80vw);
        z-index: 4999;

        filter: drop-shadow(0 8px 25px rgba(0, 0, 0, 0.5));
    }

    .content {
        display: flex;
        flex-direction: column;
        padding: 6px;
    }

    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-inline-start: 12px;
        opacity: 0.8;
    }

    kbd {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        line-height: 28px;
        text-align: center;
        font-family: inherit;
        font-weight: bold;
        border-radius: 6px;
        background-color: var(--primary-lighter);
    }

    .verse {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    .text {
        overflow: hidden;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        white-space: normal;
        opacity: 0.8;
        font-size: 0.9em;
    }
</style>
