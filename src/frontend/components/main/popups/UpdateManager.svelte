<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { sendMain } from "../../../IPC/main"
    import { alertUpdates, special, version } from "../../../stores"
    import { getOfficialUpdateData, getReleasePage, getUpdateData } from "../../../utils/checkForUpdates"
    import Loader from "../Loader.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import { registerPopupSubmit } from "../../../utils/popup"
    import { OFFICIAL_VERSION } from "../../../utils/versions"

    registerPopupSubmit(downloadLatest)

    let loading = true
    let hasError = false
    let latestVersion = ""
    let changelog = ""
    let hasUpdate = false
    let officialVersion = "" // set if newer than the one this fork is based on

    function updateSpecial(value: any, key: string) {
        special.update((a) => {
            if (!value) delete a[key]
            else a[key] = value

            return a
        })
    }

    async function checkUpdates() {
        loading = true
        hasError = false
        latestVersion = ""
        changelog = ""
        hasUpdate = false
        officialVersion = ""

        try {
            const [updateData, officialData] = await Promise.all([getUpdateData($version), getOfficialUpdateData()])

            latestVersion = updateData.latestVersion
            changelog = (updateData.changelog || "").replaceAll("\r\n", "<br>").replaceAll("-", "•")
            hasUpdate = updateData.hasUpdate
            if (officialData.hasUpdate) officialVersion = officialData.latestVersion
        } catch (error) {
            console.warn(error)
            hasError = true
        }

        loading = false
    }

    function downloadLatest() {
        if (!hasUpdate || !latestVersion) return

        sendMain(Main.URL, getReleasePage(latestVersion, false))
    }

    onMount(checkUpdates)
</script>

<div class="settings">
    <InputRow arrow={$alertUpdates}>
        <MaterialToggleSwitch style="flex: 1;" label="settings.alert_updates" checked={$alertUpdates} defaultValue={true} on:change={(e) => alertUpdates.set(e.detail)} />
        <div slot="menu">
            <MaterialToggleSwitch label="settings.alert_updates_beta" checked={$special.betaVersionAlert} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "betaVersionAlert")} />
        </div>
    </InputRow>

    <MaterialToggleSwitch label="settings.auto_updates" checked={$special.autoUpdates} on:change={(e) => updateSpecial(e.detail, "autoUpdates")} />
</div>

{#if hasUpdate}
    <div class="versions">
        <span class="value">v{$version}</span>
        <span class="label" style="color: var(--secondary);font-weight: bold;">→</span>
        <span class="value">v{latestVersion}</span>
    </div>
{/if}

{#if hasUpdate}
    <MaterialButton variant="contained" style="margin-top: 10px;" icon="download" on:click={downloadLatest}>
        <T id="about.download_latest" />
    </MaterialButton>
{:else if !loading && !hasError}
    <div class="versions">
        <span class="label" style="color: var(--secondary);font-weight: bold;">✓</span>
        <span class="value">v{$version}</span>
    </div>
{/if}

{#if !loading && !hasError}
    <div class="official">
        {#if officialVersion}
            <p><T id="about.official_update_tip" replace={[officialVersion, OFFICIAL_VERSION]} /></p>
            <MaterialButton variant="outlined" icon="launch" on:click={() => sendMain(Main.URL, getReleasePage(officialVersion, true))}>
                <T id="about.official_update_view" replace={[officialVersion]} />
            </MaterialButton>
        {:else}
            <p style="text-align: center;"><T id="about.official_based" replace={[OFFICIAL_VERSION]} /></p>
        {/if}
    </div>
{/if}

{#if loading}
    <div class="loading">
        <Loader />
    </div>
{:else if hasError || hasUpdate}
    <div class="changelog">
        <h3><T id="about.changes" /></h3>

        {#if hasError}
            <p>Error: Could not check for updates right now.</p>
        {:else if changelog}
            <div class="changelog-content">{@html changelog}</div>
        {/if}
    </div>
{/if}

<style>
    .settings {
        display: flex;
        flex-direction: column;
        margin-bottom: 10px;
    }

    .versions {
        display: flex;
        justify-content: center;
        gap: 5px;
        margin-top: 5px;
    }

    .official {
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-width: 650px;
        margin-top: 15px;
        font-size: 0.9em;
    }

    .official p {
        white-space: normal;
    }

    .value {
        color: var(--text);
        font-weight: 600;
    }

    .loading {
        margin-top: 15px;
        display: flex;
        justify-content: center;
    }

    .changelog {
        margin-top: 15px;
        padding: 16px;
        background-color: var(--primary-darker);
        border-radius: 8px;
        max-height: 300px;
        overflow-y: auto;
    }

    h3 {
        color: var(--text);
        text-decoration: underline solid var(--secondary);
        margin-bottom: 8px;
    }

    .changelog-content {
        line-height: 1.4;
    }
</style>
