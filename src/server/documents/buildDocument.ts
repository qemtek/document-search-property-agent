import type { Citation, Listing } from '../../shared/types';

function present(value: string | number | null): string {
  if (value === null) return '';
  return String(value).trim();
}

function line(label: string, value: string | number | null): string {
  const text = present(value);
  return text ? `${label}: ${text}` : '';
}

export function buildListingDocument(listing: Listing): string {
  return [
    present(listing.title),
    line('Address', listing.address),
    line('Location', listing.location),
    line('Region', listing.region),
    line('Postal area', listing.postalArea),
    listing.price === null ? '' : `Price: ${listing.currency} ${listing.price}`,
    listing.bedrooms === null ? '' : `Bedrooms: ${listing.bedrooms}`,
    listing.bathrooms === null ? '' : `Bathrooms: ${listing.bathrooms}`,
    listing.sizeSqFeet === null ? '' : `Size: ${listing.sizeSqFeet} sq ft`,
    line('Property type', listing.propertyType),
    line('Tenure', listing.tenure),
    line('Agent', listing.agent),
    line('Description', listing.description),
    line('Full description', listing.completeDescription),
    line('Features', listing.featuresText),
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildListingSnippets(listing: Listing): Citation[] {
  const fields: Array<{
    sourceField: string;
    chunkType: Citation['chunkType'];
    text: string;
  }> = [
    { sourceField: 'summary', chunkType: 'summary', text: buildSummarySnippet(listing) },
    { sourceField: 'description', chunkType: 'description', text: listing.description },
    { sourceField: 'completeDescription', chunkType: 'description', text: listing.completeDescription },
    { sourceField: 'featuresText', chunkType: 'features', text: listing.featuresText },
    {
      sourceField: 'location',
      chunkType: 'location',
      text: [listing.address, listing.location, listing.region, listing.postalArea]
        .map((value) => value.trim())
        .filter(Boolean)
        .join(', '),
    },
  ];

  return fields
    .map((field, index) => {
      const text = field.text.trim();
      return {
        snippetId: `${listing.id}:${field.sourceField}:${index}`,
        listingId: listing.id,
        sourceUrl: listing.sourceUrl,
        sourceTitle: listing.title,
        sourceField: field.sourceField,
        chunkType: field.chunkType,
        text,
        startOffset: 0,
        endOffset: text.length,
      };
    })
    .filter((snippet) => snippet.text.length > 0);
}

function buildSummarySnippet(listing: Listing): string {
  const facts = [
    listing.price === null ? '' : `Price: ${listing.currency} ${listing.price}`,
    listing.bedrooms === null ? '' : `Bedrooms: ${listing.bedrooms}`,
    listing.bathrooms === null ? '' : `Bathrooms: ${listing.bathrooms}`,
    line('Property type', listing.propertyType),
    line('Tenure', listing.tenure),
    line(
      'Location',
      [listing.address, listing.location, listing.region, listing.postalArea]
        .map((value) => value.trim())
        .filter(Boolean)
        .join(', '),
    ),
  ].filter(Boolean);

  return facts.length > 0 ? `${facts.join('. ')}.` : '';
}
