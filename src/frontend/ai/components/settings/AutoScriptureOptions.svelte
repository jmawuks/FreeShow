<script lang="ts">
    import Title from "../../../components/input/Title.svelte"
    import MaterialDropdown from "../../../components/inputs/MaterialDropdown.svelte"
    import Tip from "../../../components/main/Tip.svelte"
    import { ai } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAiScriptureSettings } from "../../scripture/scriptureSettings"

    $: settings = getAiScriptureSettings($ai)

    function updateValue(key: string, value: any) {
        ai.update((a) => {
            if (!a.scripture) a.scripture = {}
            a.scripture[key] = value
            return a
        })
    }

    const confidenceOptions = [
        { value: "ask", label: translateText("ai.confidence_ask") },
        { value: "named", label: translateText("ai.confidence_named") },
        { value: "highest", label: translateText("ai.confidence_highest"), data: "> 95%" },
        { value: "high", label: translateText("ai.confidence_high"), data: "> 75%" },
        { value: "medium", label: translateText("ai.confidence_medium"), data: "> 50%" }
    ]

    const describedOptions = [
        { value: "ask", label: translateText("ai.described_ask") },
        { value: "auto", label: translateText("ai.described_auto") }
    ]

    const readingOptions = [
        { value: "ask", label: translateText("ai.reading_ask") },
        { value: "auto", label: translateText("ai.reading_auto") }
    ]

    const wordsOptions = [
        { value: "ask", label: translateText("ai.words_ask") },
        { value: "auto", label: translateText("ai.words_auto") }
    ]
</script>

<Title label="tabs.scripture" icon="scripture" />

<MaterialDropdown label="ai.auto_present" options={confidenceOptions} value={settings.confidence} on:change={(e) => updateValue("confidence", e.detail)} />
<MaterialDropdown label="ai.described" options={describedOptions} value={settings.described} on:change={(e) => updateValue("described", e.detail)} />
<MaterialDropdown label="ai.reading" options={readingOptions} value={settings.reading} on:change={(e) => updateValue("reading", e.detail)} />
<MaterialDropdown label="ai.words" options={wordsOptions} value={settings.words} on:change={(e) => updateValue("words", e.detail)} />

<Tip type="info" value="ai.shortcuts" top={10} />
