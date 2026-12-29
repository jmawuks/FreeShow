// books can be grouped by testament
export function getBookDivs(divs: any): any[] {
    return [divs].flat().flatMap((div) => (div?.div && !div.chapter ? getBookDivs(div.div) : div ? [div] : []))
}
