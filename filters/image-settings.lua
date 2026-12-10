function Image(img)
  -- Устанавливаем ширину по умолчанию (15 см), если она не задана в Markdown
  if not img.attributes["width"] then
    img.attributes["width"] = "15cm"
  end
  return img
end