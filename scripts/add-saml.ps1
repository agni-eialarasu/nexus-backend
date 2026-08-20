param(
  [string]$MetadataUrl = '',
  [string]$ProjectRef = 'ywarberosmlnocuilewj'
)

if (-not $MetadataUrl) {
  $MetadataUrl = Read-Host 'Enter App Federation Metadata URL'
}

$argsList = @('supabase', 'sso', 'add')

if ($ProjectRef) {
  $argsList += @('--project-ref', $ProjectRef)
}

$argsList += @('--type', 'saml', '--metadata-url', $MetadataUrl)

Write-Host "Running: npx $($argsList -join ' ')"
npx @argsList

