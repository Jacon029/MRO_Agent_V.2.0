import json
import time
import os
import random
from datetime import datetime
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException

BASE_URL = "https://www.zkh360.com"
TARGET_KEYWORDS = ["劳保手套", "防护手套", "防割手套", "安全手套"]
TARGET_COUNT = 200
OUTPUT_DIR = "data/raw"

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0"
]

def get_random_delay():
    return random.uniform(3, 6)

def init_driver():
    options = Options()
    options.add_argument('--headless=new')
    options.add_argument('--disable-gpu')
    options.add_argument('--no-sandbox')
    options.add_argument('--disable-dev-shm-usage')
    options.add_argument(f'user-agent={random.choice(USER_AGENTS)}')
    options.add_argument('--window-size=1920,1080')
    options.add_argument('--disable-blink-features=AutomationControlled')
    options.add_experimental_option('excludeSwitches', ['enable-automation'])
    options.add_experimental_option('useAutomationExtension', False)
    
    driver = webdriver.Chrome(options=options)
    driver.execute_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
    return driver

def search_products(driver, keyword):
    try:
        url = f"{BASE_URL}/search?keyword={keyword}"
        driver.get(url)
        time.sleep(get_random_delay())
        
        WebDriverWait(driver, 30).until(
            EC.presence_of_element_located((By.CLASS_NAME, "search-box"))
        )
        time.sleep(get_random_delay())
        
        product_links = []
        page = 1
        
        while len(product_links) < 100:
            try:
                items = driver.find_elements(By.CSS_SELECTOR, ".product-item, .goods-item, .item-box")
                for item in items:
                    try:
                        link = item.find_element(By.TAG_NAME, "a").get_attribute("href")
                        if link and "product" in link:
                            product_links.append(link)
                    except NoSuchElementException:
                        continue
                
                next_page_btn = driver.find_elements(By.CSS_SELECTOR, ".next-page, .pagination-next")
                if next_page_btn:
                    next_page_btn[0].click()
                    time.sleep(get_random_delay())
                    page += 1
                else:
                    break
            except Exception as e:
                print(f"  第{page}页异常: {e}")
                break
        
        print(f"  搜索到 {len(product_links)} 个商品链接")
        return product_links[:100]
    
    except Exception as e:
        print(f"  搜索异常: {e}")
        return []

def extract_product_detail(driver, url):
    try:
        driver.get(url)
        time.sleep(get_random_delay())
        
        WebDriverWait(driver, 30).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, "h1, .product-name, .goods-name"))
        )
        time.sleep(get_random_delay())
        
        product = {"product_url": url, "category": "劳保手套", "supplier": "震坤行平台"}
        
        try:
            name_element = driver.find_element(By.CSS_SELECTOR, "h1, .product-name, .goods-name")
            product["product_name"] = name_element.text.strip()
        except NoSuchElementException:
            product["product_name"] = ""
        
        try:
            brand_element = driver.find_element(By.CSS_SELECTOR, ".brand-name, .product-brand, .brand")
            product["brand_name"] = brand_element.text.strip()
        except NoSuchElementException:
            product["brand_name"] = ""
        
        try:
            price_element = driver.find_element(By.CSS_SELECTOR, ".price-value, .product-price, .goods-price, .price")
            price_text = price_element.text.strip()
            price_num = ''.join(filter(str.isdigit, price_text))
            product["price"] = float(price_num) if price_num else 0
        except NoSuchElementException:
            product["price"] = 0
        
        try:
            material_element = driver.find_element(By.CSS_SELECTOR, ".material, .product-material")
            product["material"] = material_element.text.strip()
        except NoSuchElementException:
            product["material"] = ""
        
        try:
            spec_table = driver.find_element(By.CSS_SELECTOR, ".spec-table, .product-spec")
            rows = spec_table.find_elements(By.TAG_NAME, "tr")
            for row in rows:
                cols = row.find_elements(By.TAG_NAME, "td")
                if len(cols) >= 2:
                    key = cols[0].text.strip()
                    value = cols[1].text.strip()
                    if "防护等级" in key:
                        product["protective_level"] = value
                    elif "尺寸" in key:
                        product["size"] = value
                    elif "颜色" in key:
                        product["color"] = value
                    elif "材质" in key:
                        product["material"] = value
                    elif "起订量" in key:
                        product["min_order"] = value
        except NoSuchElementException:
            pass
        
        try:
            cert_element = driver.find_element(By.CSS_SELECTOR, ".certification, .cert-info")
            product["certifications"] = cert_element.text.strip()
        except NoSuchElementException:
            product["certifications"] = ""
        
        try:
            image_elements = driver.find_elements(By.CSS_SELECTOR, ".product-image img, .goods-image img")
            product["images"] = [img.get_attribute("src") for img in image_elements[:3]]
        except NoSuchElementException:
            product["images"] = []
        
        try:
            scene_element = driver.find_element(By.CSS_SELECTOR, ".scene, .applicable-scene")
            product["applicable_scenes"] = scene_element.text.strip()
        except NoSuchElementException:
            product["applicable_scenes"] = ""
        
        if "min_order" not in product:
            product["min_order"] = "1副"
        
        return product
    
    except Exception as e:
        print(f"  提取详情异常: {e}")
        return None

def save_data(products):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{OUTPUT_DIR}/zkh_gloves_{timestamp}.json"
    
    data = {
        "timestamp": datetime.now().isoformat(),
        "total_count": len(products),
        "keywords": TARGET_KEYWORDS,
        "products": products
    }
    
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    
    print(f"\n=== 数据已保存: {filename} ===")
    print(f"采集商品数量: {len(products)}")
    return filename

def run():
    print("=== 开始采集震坤行劳保手套数据 ===")
    print(f"目标采集量: {TARGET_COUNT}")
    print(f"搜索关键词: {TARGET_KEYWORDS}")
    print("爬虫脚本独立运行，不修改MVP底层架构")
    
    driver = init_driver()
    products = []
    visited_urls = set()
    
    try:
        for keyword in TARGET_KEYWORDS:
            if len(products) >= TARGET_COUNT:
                break
            
            print(f"\n=== 搜索: {keyword} ===")
            links = search_products(driver, keyword)
            
            for link in links:
                if len(products) >= TARGET_COUNT:
                    break
                
                if link in visited_urls:
                    continue
                
                visited_urls.add(link)
                
                print(f"\n[{len(products) + 1}] 采集: {link}")
                product = extract_product_detail(driver, link)
                
                if product:
                    products.append(product)
                    print(f"成功: {product.get('product_name', '')}")
                else:
                    print("失败: 无法提取详情")
                
                time.sleep(get_random_delay())
            
            if len(products) >= TARGET_COUNT:
                break
    
    finally:
        driver.quit()
    
    save_data(products)
    print("\n=== 采集完成 ===")

if __name__ == "__main__":
    run()
