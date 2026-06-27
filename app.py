import os
import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
_cache = {
    "data": None,
    "timestamp": 0
}
CACHE_DURATION = 300  # Cache for 5 minutes

def parse_feed_content(html_content):
    """
    Parses the HTML content of a release note entry, splitting it by <h3> categories
    and returning a list of structured updates.
    """
    if not html_content:
        return []
        
    soup = BeautifulSoup(html_content, 'html.parser')
    updates = []
    
    current_type = "General"
    current_content = []
    
    # We want to iterate through children. Some might be nav strings (whitespace).
    # To reliably group siblings after each <h3>, we can walk the children of soup.
    for child in soup.contents:
        if child.name == 'h3':
            # Save the previous category block if it has content
            if current_content:
                html_str = "".join(str(e) for e in current_content).strip()
                text_str = BeautifulSoup(html_str, 'html.parser').get_text().strip()
                if html_str:
                    updates.append({
                        "type": current_type,
                        "html": html_str,
                        "text": text_str
                    })
            current_type = child.get_text().strip()
            current_content = []
        elif child.name is not None or (child.string and child.string.strip()):
            # Accumulate content (tags or non-empty strings)
            current_content.append(child)
            
    # Save the final block
    if current_content:
        html_str = "".join(str(e) for e in current_content).strip()
        text_str = BeautifulSoup(html_str, 'html.parser').get_text().strip()
        if html_str:
            updates.append({
                "type": current_type,
                "html": html_str,
                "text": text_str
            })
            
    # Fallback if no updates were parsed but content is present
    if not updates and html_content.strip():
        text_str = soup.get_text().strip()
        updates.append({
            "type": "General",
            "html": html_content.strip(),
            "text": text_str
        })
        
    return updates

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
    except Exception as e:
        raise RuntimeError(f"Failed to fetch release notes: {e}")
        
    # Parse the XML
    try:
        root = ET.fromstring(response.content)
    except ET.ParseError as e:
        raise RuntimeError(f"Failed to parse XML: {e}")
        
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = []
    
    for entry in root.findall('atom:entry', namespaces):
        title_el = entry.find('atom:title', namespaces)
        date_str = title_el.text if title_el is not None else "Unknown Date"
        
        updated_el = entry.find('atom:updated', namespaces)
        updated_val = updated_el.text if updated_el is not None else ""
        
        id_el = entry.find('atom:id', namespaces)
        id_val = id_el.text if id_el is not None else ""
        
        # Link
        link_el = entry.find("atom:link[@rel='alternate']", namespaces)
        if link_el is None:
            link_el = entry.find("atom:link", namespaces)
        link_href = link_el.attrib.get('href', '') if link_el is not None else ""
        
        # If the link is relative, make it absolute (though they are usually absolute in GCP feed)
        if link_href and link_href.startswith('/'):
            link_href = f"https://cloud.google.com{link_href}"
            
        content_el = entry.find('atom:content', namespaces)
        html_content = content_el.text if content_el is not None else ""
        
        # Generate date slug for anchoring and indexing
        # e.g., "tag:google.com,2016:bigquery-release-notes#June_17_2026" -> "June_17_2026"
        date_slug = "date_" + str(len(entries))
        if "#" in id_val:
            date_slug = id_val.split("#")[-1]
        elif date_str:
            date_slug = date_str.replace(" ", "_").replace(",", "")
            
        sub_updates = parse_feed_content(html_content)
        
        # Enrich sub-updates with an index and a parent date slug
        for idx, item in enumerate(sub_updates):
            item["id"] = f"{date_slug}_{idx}"
            # Ensure links in the parsed html are targeting blank tabs
            sub_soup = BeautifulSoup(item["html"], 'html.parser')
            for a_tag in sub_soup.find_all('a'):
                a_tag['target'] = '_blank'
                a_tag['rel'] = 'noopener noreferrer'
            item["html"] = str(sub_soup)
            
        entries.append({
            "date": date_str,
            "updated": updated_val,
            "link": link_href,
            "date_slug": date_slug,
            "updates": sub_updates
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not _cache["data"] or (current_time - _cache["timestamp"] > CACHE_DURATION):
        try:
            entries = fetch_and_parse_feed()
            _cache["data"] = entries
            _cache["timestamp"] = current_time
            cached = False
        except Exception as e:
            # If fetch fails but we have cached data, return cached data with a warning
            if _cache["data"]:
                return jsonify({
                    "success": True,
                    "cached": True,
                    "warning": f"Could not refresh feed: {str(e)}. Using cached data.",
                    "data": _cache["data"]
                })
            return jsonify({
                "success": False,
                "error": str(e)
            }), 500
    else:
        entries = _cache["data"]
        cached = True
        
    return jsonify({
        "success": True,
        "cached": cached,
        "data": entries
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)
